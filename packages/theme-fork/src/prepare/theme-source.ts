import type { ClassString, Range } from '../core/class-strings.ts'
import type { Edit } from '../core/edits.ts'
import type { ContentFragment } from './fragment.ts'

/*
A stock theme's source, read at build time (index.ts), for the writers (assemble.ts): its code, and
where in it are its top-level declarations, its plugin object, its class strings, and the edits
of the transforms that are the same for every fork. The stock index.tsx is one `PluginInput` for every
view. A fork splits it in two (FORK-CLI.md, section 2): `EventCalendar` takes the standard views'
part, and `Scheduler` the resource options (`resource*`, `timeline*`) and the premium views
(`timeline`, `resourceTimeGrid` and the rest), with the helpers only they use.

Every position is an index into `code`.
*/
export interface ThemeSource {
  // The framework's source: the stock index.tsx (with h() calls for vanilla), with single quotes,
  // then a Vue or Angular content fragment's script
  code: string
  imports: SourceImport[]
  decls: TopLevelDecl[] // in source order, without the imports and the plugin
  plugin: PluginParts
  classStrings: ClassString[] // in source order
  tailwind: { edits: Edit[], warnings: string[] } // the Tailwind transform of the code
  typeEdits: Edit[] // TypeScript to JavaScript
  fragment: ContentFragment | null // Vue and Angular: the content markup
}

/*
A name the theme source imports. Its module isn't kept: a fork imports it from the framework package,
or from where the adapter's `importSources` says
*/
export interface SourceImport {
  local: string
  name: string
  isType: boolean
}

/*
A top-level `const` or `function`. Its chunk is its text with the comments and blank lines before it.
*/
export interface TopLevelDecl {
  name: string
  chunkStart: number
  start: number
  end: number
  refs: string[] // the names it reads
  afterPlugin: boolean // ex: the SVG helpers at the bottom of the file
  inFragment: boolean // from a Vue or Angular content fragment's script, appended to the source
}

export interface PluginParts {
  name: string // the plugin's `name`
  optionDefaults: PluginSection | null
  views: PluginSection | null
  buttons: ButtonIcon[] // the buttons in `optionDefaults.buttons` with an icon
}

/*
A button in `optionDefaults.buttons` with an `iconContent`, which Vue and Angular forks write as markup
*/
export interface ButtonIcon {
  name: string // ex: 'prev'
  value: Range // the button's object, ex: `{ iconContent: … }`
  iconContent: Range // its `iconContent` property
  iconValue: Range // the property's value
}

/*
The `optionDefaults` or `views` object, and each property's chunk: from after the previous property's
comma to after its own, so with the comments and blank lines before it
*/
export interface PluginSection {
  object: Range // the object, braces included
  props: PropChunk[]
}

export interface PropChunk {
  key: string
  node: { start: number, key: Range, value: Range } | null // null for a spread or a method
  chunkStart: number
  chunkEnd: number
  refs: string[]
  refsWithoutIcons?: string[] // `buttons`: what it reads besides its buttons' `iconContent`
  isScheduler: boolean
  isContent: boolean // a `*Content` option, which Vue and Angular forks write as markup
}

export const SCHEDULER_KEY_RE = /^(resource|timeline)/

/*
Which declarations each file needs. `EventCalendar` gets what its part of the plugin uses, and the
helpers that uses, transitively. `Scheduler` gets what only its part uses, and imports from
`EventCalendar` what both use, which `EventCalendar` then exports, with or without the scheduler.
*/
export interface SourceSplit {
  eventCalendarDecls: Set<string>
  schedulerDecls: Set<string>
  sharedDecls: Set<string> // in eventCalendarDecls, and used by the Scheduler's code too, or would be
  eventCalendarRefs: Set<string> // everything EventCalendar's code reads, imports included
  schedulerRefs: Set<string>
}

export function splitThemeSource(
  source: ThemeSource,
  withScheduler: boolean,
  markup: MarkupRefs | null = null,
): SourceSplit {
  const declsByName = new Map(source.decls.map((decl) => [decl.name, decl]))
  const sections = [source.plugin.optionDefaults, source.plugin.views].filter(Boolean) as PluginSection[]

  const eventCalendarRefs = new Set<string>()
  const schedulerRefs = new Set<string>()
  for (const section of sections) {
    for (const prop of section.props) {
      const refs = prop.isScheduler ? schedulerRefs : eventCalendarRefs
      if (!markup) {
        addAll(refs, prop.refs)
      } else if (prop.key === 'buttons' && section === source.plugin.optionDefaults) {
        addAll(refs, prop.refsWithoutIcons!)
      } else if (!prop.isContent) {
        addAll(refs, prop.refs)
      }
    }
  }
  if (markup) {
    addAll(eventCalendarRefs, markup.eventCalendar)
    addAll(schedulerRefs, markup.scheduler)
  }

  const eventCalendarDecls = closeOver(eventCalendarRefs, declsByName)
  // what the Scheduler would use, worked out with or without it, so EventCalendar exports the same
  // names either way
  const schedulerUses = closeOver(schedulerRefs, declsByName)
  const schedulerOwnDecls = new Set([...schedulerUses].filter((name) => !eventCalendarDecls.has(name)))
  const schedulerDecls = withScheduler ? schedulerOwnDecls : new Set<string>()

  // what the Scheduler's own code reads from EventCalendar
  const sharedDecls = new Set<string>()
  const schedulerCodeRefs = new Set(schedulerRefs)
  for (const name of schedulerOwnDecls) {
    addAll(schedulerCodeRefs, declsByName.get(name)!.refs)
  }
  for (const name of schedulerCodeRefs) {
    if (eventCalendarDecls.has(name)) {
      sharedDecls.add(name)
    }
  }

  for (const name of eventCalendarDecls) {
    addAll(eventCalendarRefs, declsByName.get(name)!.refs)
  }

  return {
    eventCalendarDecls,
    schedulerDecls,
    sharedDecls,
    eventCalendarRefs,
    schedulerRefs: withScheduler ? schedulerCodeRefs : new Set<string>(),
  }
}

/*
The names a Vue or Angular fork's content markup reads, by the file it's in. Its `*Content` options and
button icons are then left out of the options, with what only they read.
*/
export interface MarkupRefs {
  eventCalendar: Set<string>
  scheduler: Set<string>
}

function closeOver(refs: Set<string>, declsByName: Map<string, TopLevelDecl>): Set<string> {
  const names = new Set<string>()
  const queue = [...refs]
  while (queue.length) {
    const name = queue.pop()!
    const decl = declsByName.get(name)
    if (decl && !names.has(name)) {
      names.add(name)
      queue.push(...decl.refs)
    }
  }
  return names
}

function addAll<T>(set: Set<T>, items: Iterable<T>): void {
  for (const item of items) {
    set.add(item)
  }
}
