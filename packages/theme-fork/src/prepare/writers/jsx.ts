import { joinSections } from '../../core/text.ts'
import { preactAdapter, reactAdapter } from '../../frameworks/jsx.ts'
import { formatJsxEntries } from '../entries.ts'
import { getComponentEntries, getMergedKeys, needsViewsCast, userVar } from './components.ts'
import { addImport, formatImport, formatImports } from './imports.ts'
import type { ForkPieces, ForkWriter, ImportedName, ModulePieces } from './writer.ts'

/*
React and Preact: an `EventCalendar` component that renders <FullCalendar> with the theme's options as
its props, and a `Scheduler` that renders `EventCalendar` with the resource views' options, as the
demos page writes them (FORK-CLI.md, section 2). The app's props are spread after the theme's, and
merged as components.ts says.
*/
export const reactWriter = createJsxWriter('react')
export const preactWriter = createJsxWriter('preact')

function createJsxWriter(name: 'react' | 'preact'): ForkWriter {
  const packageName = `@fullcalendar/${name}`
  const schedulerPackageName = `@fullcalendar/${name}-scheduler`
  const forwardRefSource = name === 'react' ? 'react' : 'preact/compat'

  return {
    adapter: name === 'react' ? reactAdapter : preactAdapter,

    writeFiles(pieces) {
      const ext = pieces.options.typescript ? 'tsx' : 'jsx'
      const files: Record<string, string> = {}
      files[`EventCalendar.${ext}`] = writeComponent(pieces, pieces.eventCalendar, false, packageName, schedulerPackageName, forwardRefSource)
      if (pieces.scheduler) {
        files[`Scheduler.${ext}`] = writeComponent(pieces, pieces.scheduler, true, packageName, schedulerPackageName, forwardRefSource)
      }
      return files
    },
  }
}

function writeComponent(
  pieces: ForkPieces,
  module: ModulePieces,
  isScheduler: boolean,
  packageName: string,
  schedulerPackageName: string,
  forwardRefSource: string,
): string {
  const { typescript } = pieces.options
  const name = isScheduler ? 'Scheduler' : 'EventCalendar'
  const inner = isScheduler ? 'EventCalendar' : 'FullCalendar'
  const merged = getMergedKeys(module)
  const castViews = needsViewsCast(module)

  const imports: ImportedName[] = [...module.imports]
  addImport(imports, { name: 'forwardRef', isType: false, source: forwardRefSource })
  if (typescript) {
    addImport(imports, { name: 'ForwardedRef', isType: true, source: forwardRefSource })
    addImport(imports, { name: 'CalendarOptions', isType: true, source: packageName })
    addImport(imports, { name: 'CalendarRef', isType: true, source: packageName })
    if (castViews) {
      addImport(imports, { name: 'ViewOptions', isType: true, source: packageName })
    }
  }
  const importLines = formatImports(imports, isScheduler ? null : 'FullCalendar', packageName)
  if (isScheduler) {
    if (typescript) {
      importLines.push(`import type {} from '${schedulerPackageName}' // the resource options' types`)
    }
    importLines.push(formatImport('import', null, ['EventCalendar', ...module.fromEventCalendar], './EventCalendar'))
  }

  const params = `{ ${[...merged.map((key) => `${key}: ${userVar(key)}`), '...restOptions'].join(', ')} }`
  const signature = typescript
    ? [
        `export const ${name} = forwardRef(function ${name}(`,
        `  ${params}: CalendarOptions & { id?: string },`,
        '  ref: ForwardedRef<CalendarRef>,',
        ') {',
      ]
    : [`export const ${name} = forwardRef(function ${name}(`, `  ${params},`, '  ref,', ') {']

  const props = formatJsxEntries(getComponentEntries(module, castViews && typescript), '      ')
  const component = [
    ...getComment(isScheduler),
    ...signature,
    '  return (',
    `    <${inner}`,
    '      ref={ref}',
    ...(props ? [props] : []),
    '      {...restOptions}',
    '    />',
    '  )',
    '})',
  ].join('\n')

  return joinSections([
    importLines.join('\n'),
    module.decls,
    component,
    module.functions,
  ])
}

function getComment(isScheduler: boolean): string[] {
  return isScheduler
    ? [
        '/*',
        'Renders <EventCalendar> with the resource views\' options, and takes the same props, merging',
        '`views` the same way',
        '*/',
      ]
    : [
        '/*',
        'Renders <FullCalendar> with the theme\'s options, and takes the same props, `ref` included. The',
        'app\'s props go after the theme\'s, so they replace them, except `buttons` and `views`, which are',
        'merged one level deep: by button, and by view',
        '*/',
      ]
}
