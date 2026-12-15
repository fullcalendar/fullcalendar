import { STYLES_VAR } from '../core/class-tokens.ts'
import { EditableCode } from '../core/edits.ts'
import { type ClassTransform, transformClassStrings, transformMarkupClasses } from './class-transforms.ts'
import { readEntries } from './entries.ts'
import { BUTTON_ICON_KEY, type ContentFragment, type FragmentKind, type MarkupUnit, getTemplateName } from './fragment.ts'
import {
  type MarkupRefs,
  type PluginSection,
  type PropChunk,
  type SourceSplit,
  type ThemeSource,
  type TopLevelDecl,
  splitThemeSource,
} from './theme-source.ts'
import type { ForkPieces, ForkWriter, ImportedName, ModulePieces, WriteOptions } from './writers/writer.ts'

export interface AssembleOptions extends WriteOptions {
  prefix: string // css: the classes' prefix
  moduleNames: Map<string, string> | null // css-modules: the markup's classes' names in the module
  tailwindReplacements: [string, string][] // tailwind: the runs of classes to swap, as for the code
}

/*
Writes a fork's files from a stock theme's source, as the build prepared it (index.ts), without their
provenance headers: the source cut into the EventCalendar's and the Scheduler's pieces, which the
framework's writer puts together. The build writes each fork it ships this way (fork-files.ts).

The classes in the code get the css styling's prefix, or the Tailwind transform. A css-modules fork
leaves the code's classes as they are, since a fork makes their lookups itself
(core/class-tokens.ts); its markup's get theirs, and its files no import of the module, which the
build adds itself.
*/
export function assembleFork(writer: ForkWriter, source: ThemeSource, options: AssembleOptions): Record<string, string> {
  const kind = writer.contentFragment || null
  const fragment = kind ? source.fragment : null
  if (kind && !fragment) {
    throw new Error(`The ${source.plugin.name} source has no ${kind} content markup`)
  }
  const split = splitThemeSource(source, options.scheduler, fragment && getMarkupRefs(source, fragment))
  const units = fragment ? fragment.units.filter((unit) => options.scheduler || !unit.isScheduler) : []
  const s = new EditableCode(source.code)

  let markupTransform: ClassTransform
  if (options.styling === 'tailwind') {
    s.apply(source.tailwind.edits)
    if (source.tailwind.warnings.length) {
      throw new Error(`The ${source.plugin.name} source's Tailwind transform warns: ${source.tailwind.warnings.join('. ')}`)
    }
    markupTransform = { kind: 'tailwind', dropResets: true, replacements: options.tailwindReplacements }
  } else if (options.styling === 'css') {
    markupTransform = { kind: 'prefix', prefix: options.prefix }
    transformClassStrings(source.classStrings, s, markupTransform)
  } else {
    const names = options.moduleNames!
    markupTransform = { kind: 'module', getName: (className) => names.get(className)!, stylesVar: STYLES_VAR }
  }
  const markup = units.map((unit) => (
    { ...unit, text: transformMarkupClasses(unit.text, markupTransform, writer.markupIndent).text }
  ))

  if (!options.typescript) {
    s.apply(source.typeEdits)
  }
  const removed = kind ? moveContentOptions(source, s, kind) : new Set<PropChunk>()

  // Stripping resets for Tailwind deletes the entire `scopeClass: 'root-reset'` property.
  // Skip any option removed this way so component writers don't read its value from deleted text.
  if (options.styling === 'tailwind') {
    for (const prop of source.plugin.optionDefaults?.props || []) {
      const node = prop.node
      if (node && source.tailwind.edits.some(([kind, start, end]) =>
        kind === 'r' && start <= node.start && end >= node.value.end
      )) {
        removed.add(prop)
      }
    }
  }

  const importSources = writer.importSources || {}
  const pieces = cutPieces(source, split, s, writer.adapter.packageName, importSources, options, fragment, markup, removed)
  return writer.writeFiles(pieces)
}

/*
The theme's declarations and imports each file's markup reads
*/
function getMarkupRefs(source: ThemeSource, fragment: ContentFragment): MarkupRefs {
  const names = new Set([...source.decls.map((decl) => decl.name), ...getValueImports(source)])
  const refs: MarkupRefs = { eventCalendar: new Set(), scheduler: new Set() }
  for (const unit of fragment.units) {
    for (const name of unit.refs) {
      if (names.has(name)) {
        (unit.isScheduler ? refs.scheduler : refs.eventCalendar).add(name)
      }
    }
  }
  return refs
}

/*
The names the theme imports that markup can read, ex: joinClassNames, which Angular's icons call
*/
function getValueImports(source: ThemeSource): string[] {
  return ['joinClassNames', ...source.imports.filter((item) => !item.isType).map((item) => item.local)]
}

/*
Hands the `*Content` options and the button icons over to the markup. Vue takes the content options
out, since its slots fill those parts, and marks the icon buttons as such, since its icons come from
the top-level `buttonIconContent` slot (FORK-CLI.md, "Button icons by framework"). Angular keeps
them, each returning its template, which the component reads from its view. Returns the options taken
out.
*/
function moveContentOptions(source: ThemeSource, s: EditableCode, kind: FragmentKind): Set<PropChunk> {
  const removed = new Set<PropChunk>()
  for (const section of getSections(source)) {
    for (const prop of section.props) {
      if (prop.isContent) {
        if (kind === 'vue') {
          s.remove(prop.chunkStart, prop.chunkEnd)
          removed.add(prop)
        } else {
          s.overwrite(prop.node!.value.start, prop.node!.value.end, `() => this.${getTemplateName(prop.key)}`)
        }
      }
    }
  }

  // the build checked that each icon button has nothing but its icon
  for (const button of source.plugin.buttons) {
    if (kind === 'vue') {
      // `iconDisplay` is the component's: 'icon', unless the app sets `buttonDisplay` (vue.ts)
      s.overwrite(button.value.start, button.value.end, '{ display: iconDisplay }')
    } else {
      s.overwrite(button.iconValue.start, button.iconValue.end, `() => this.${getTemplateName(BUTTON_ICON_KEY)}`)
    }
  }
  return removed
}

function getSections(source: ThemeSource): PluginSection[] {
  return [source.plugin.optionDefaults, source.plugin.views].filter(Boolean) as PluginSection[]
}

/*
Cuts the transformed source into the EventCalendar's and the Scheduler's pieces
*/
function cutPieces(
  source: ThemeSource,
  split: SourceSplit,
  s: EditableCode,
  packageName: string,
  importSources: Record<string, string>,
  options: WriteOptions,
  fragment: ContentFragment | null,
  markup: MarkupUnit[],
  removed: Set<PropChunk>, // the options the markup took the place of
): ForkPieces {
  const sections = getSections(source)
  const { optionDefaults, views } = source.plugin

  // EventCalendar: the source without the scheduler's parts, exporting what the Scheduler imports
  const eventCalendarS = s.clone()
  for (const section of sections) {
    for (const prop of section.props) {
      if (prop.isScheduler) {
        eventCalendarS.remove(prop.chunkStart, prop.chunkEnd)
      }
    }
  }
  const sharedDecls = source.decls.filter((decl) => split.sharedDecls.has(decl.name))
  if (fragment && sharedDecls.some((decl) => decl.inFragment)) {
    // an Angular component's members can't be shared. A Vue component's could, but none need to be
    throw new Error('A content fragment declares something both components\' markup reads')
  }
  for (const decl of sharedDecls) {
    eventCalendarS.prependRight(decl.start, 'export ')
  }

  const eventCalendarDecls = source.decls.filter((decl) => split.eventCalendarDecls.has(decl.name))
  const functionsHeading = getFunctionsHeading(source)
  const helpersHeading = fragment ? fragment.heading : ''
  // what the markup reads that the fragment doesn't declare: the theme's declarations, and imports
  const readableNames = new Set([
    ...source.decls.filter((decl) => !decl.inFragment).map((decl) => decl.name),
    ...getValueImports(source),
  ])
  const getMarkupReads = (units: MarkupUnit[]) => [
    ...new Set(units.flatMap((unit) => [...unit.refs].filter((name) => readableNames.has(name)))),
  ]
  const eventCalendarMarkup = markup.filter((unit) => !unit.isScheduler)

  const eventCalendar: ModulePieces = {
    pluginName: source.plugin.name,
    imports: [],
    decls: joinChunks(eventCalendarS, eventCalendarDecls.filter((decl) => !decl.afterPlugin)),
    optionDefaults: optionDefaults ? sliceInside(eventCalendarS, optionDefaults) : null,
    views: views ? sliceInside(eventCalendarS, views) : null,
    functions: joinFunctions(eventCalendarS, eventCalendarDecls.filter((decl) => decl.afterPlugin && !decl.inFragment), functionsHeading),
    fromEventCalendar: [],
    entries: optionDefaults ? readEntries(s, optionDefaults, (prop) => !prop.isScheduler && !removed.has(prop)) : [],
    viewEntries: views ? readEntries(s, views, (prop) => !prop.isScheduler) : [],
    helpers: joinFunctions(eventCalendarS, eventCalendarDecls.filter((decl) => decl.inFragment), helpersHeading),
    markup: eventCalendarMarkup,
    markupReads: getMarkupReads(eventCalendarMarkup),
  }
  eventCalendar.imports = getImports(source, split.eventCalendarRefs, eventCalendar, packageName, importSources, options)

  let scheduler: ModulePieces | null = null
  if (options.scheduler) {
    const schedulerDecls = source.decls.filter((decl) => split.schedulerDecls.has(decl.name))
    const joinSchedulerProps = (section: PluginSection | null) => {
      const props = section ? section.props.filter((prop) => prop.isScheduler && !removed.has(prop)) : []
      return props.length ? props.map((prop) => s.slice(prop.chunkStart, prop.chunkEnd)).join('') : null
    }
    const schedulerMarkup = markup.filter((unit) => unit.isScheduler)
    scheduler = {
      pluginName: source.plugin.name + '-scheduler',
      imports: [],
      decls: joinChunks(s, schedulerDecls.filter((decl) => !decl.afterPlugin)),
      optionDefaults: joinSchedulerProps(optionDefaults),
      views: joinSchedulerProps(views),
      functions: joinFunctions(s, schedulerDecls.filter((decl) => decl.afterPlugin && !decl.inFragment), functionsHeading),
      fromEventCalendar: sharedDecls.map((decl) => decl.name),
      entries: optionDefaults ? readEntries(s, optionDefaults, (prop) => prop.isScheduler && !removed.has(prop)) : [],
      viewEntries: views ? readEntries(s, views, (prop) => prop.isScheduler) : [],
      helpers: joinFunctions(s, schedulerDecls.filter((decl) => decl.inFragment), helpersHeading),
      markup: schedulerMarkup,
      markupReads: getMarkupReads(schedulerMarkup),
    }
    scheduler.imports = getImports(source, split.schedulerRefs, scheduler, packageName, importSources, options)
  }

  return { options, eventCalendar, scheduler }
}

function sliceInside(s: EditableCode, section: PluginSection): string {
  return s.slice(section.object.start + 1, section.object.end - 1).replace(/\s*$/, '')
}

function joinChunks(s: EditableCode, decls: TopLevelDecl[]): string {
  return decls.map((decl) => s.slice(decl.chunkStart, decl.end)).join('')
}

/*
The heading the source gives its helper functions, like "SVGs": a comment with a blank line
after it, before the first function after the plugin
*/
function getFunctionsHeading(source: ThemeSource): string {
  const first = source.decls.find((decl) => decl.afterPlugin)
  if (!first) {
    return ''
  }
  const match = source.code.slice(first.chunkStart, first.start).match(/^\s*(\/\*[\s\S]*?\*\/)\n\s*\n/)
  return match ? match[1] : ''
}

function joinFunctions(s: EditableCode, decls: TopLevelDecl[], heading: string): string {
  if (!decls.length) {
    return ''
  }
  const text = joinChunks(s, decls).replace(/^\s*/, '')
  return text.startsWith(heading) ? text : heading + '\n\n' + text
}

/*
The names a module's code reads from the framework package (or from where `importSources` says).
In JavaScript, only the values.
*/
function getImports(
  source: ThemeSource,
  refs: Set<string>,
  pieces: ModulePieces,
  packageName: string,
  importSources: Record<string, string>,
  options: WriteOptions,
): ImportedName[] {
  const names = new Set(refs)
  const code = [pieces.decls, pieces.optionDefaults, pieces.views, pieces.functions, pieces.helpers].join('\n')
  if (/\bjoinClassNames\(/.test(code)) {
    // a call the source makes, or the Tailwind transform kept. A css-modules fork's own calls get their
    // import from the build (fork-files.ts)
    names.add('joinClassNames')
  }

  const imports: ImportedName[] = []
  for (const name of names) {
    const imported = source.imports.find((item) => item.local === name)
    if (name === 'joinClassNames' || imported) {
      const isType = imported ? imported.isType : false
      if (!isType || options.typescript) {
        imports.push({ name, isType, source: importSources[name] || packageName })
      }
    }
  }
  return imports
}
