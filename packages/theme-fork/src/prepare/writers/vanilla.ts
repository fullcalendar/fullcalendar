import { joinSections } from '../../core/text.ts'
import { vanillaAdapter } from '../../frameworks/vanilla.ts'
import { addImport, formatImport, formatImports } from './imports.ts'
import type { ForkPieces, ForkWriter, ImportedName, ModulePieces } from './writer.ts'

const PACKAGE_NAME = vanillaAdapter.packageName
const SCHEDULER_PACKAGE_NAME = 'fullcalendar-scheduler'

/*
Vanilla JS: no components, so the fork is the theme's plugins themselves: each file is the theme's own
code, top to bottom as in the stock source, its helpers, its plugin object and its SVG icons, with its
content markup as `h()` calls from fullcalendar/preact. scheduler.ts's plugin holds nothing of the
event calendar's, so an app passes both, in order: `plugins: [eventCalendarTheme, schedulerTheme]`.
(Not `deps`: core applies a plugin's deps after it, so the event calendar's options would win.)
*/
export const vanillaWriter: ForkWriter = {
  adapter: vanillaAdapter,
  importSources: {
    h: 'fullcalendar/preact',
    Fragment: 'fullcalendar/preact',
    ResourceExpanderInfo: SCHEDULER_PACKAGE_NAME,
  },

  writeFiles(pieces) {
    const extension = pieces.options.typescript ? '.ts' : '.js'
    const files: Record<string, string> = {}
    files['event-calendar' + extension] = writeModule(pieces, pieces.eventCalendar, false)
    if (pieces.scheduler) {
      files['scheduler' + extension] = writeModule(pieces, pieces.scheduler, true)
    }
    return files
  },
}

/*
The event calendar's file, or the scheduler's, which imports what both use from the event calendar's
*/
function writeModule(pieces: ForkPieces, module: ModulePieces, isScheduler: boolean): string {
  const { typescript } = pieces.options
  const imports = [...module.imports]

  addSkeletonImports(imports, module, typescript)

  const importLines = formatImports(imports, null, PACKAGE_NAME)
  if (isScheduler && typescript && !imports.some((imported) => imported.source === SCHEDULER_PACKAGE_NAME)) {
    importLines.push(`import type {} from '${SCHEDULER_PACKAGE_NAME}' // the resource options' types`)
  }
  if (module.fromEventCalendar.length) {
    // without a bundler, a browser needs the extension
    importLines.push(formatImport('import', null, module.fromEventCalendar, typescript ? './event-calendar' : './event-calendar.js'))
  }

  const varName = isScheduler ? 'schedulerTheme' : 'eventCalendarTheme'
  const comment = isScheduler
    ? 'The resource views\' part of the theme, as a plugin. Pass it in `plugins` after the event\n' +
      'calendar\'s part, eventCalendarTheme, so its options win where both set one'
    : 'The theme, as a plugin: pass it in `plugins` in place of the stock theme'

  return joinSections([
    importLines.join('\n'),
    module.decls,
    formatViewsConst(module, typescript) + `/*\n${comment}\n*/\n` + formatPlugin(varName, module, typescript),
    `export default ${varName}`,
    module.functions,
  ])
}

/*
The names the file's own code needs, beside what the theme's code reads
*/
function addSkeletonImports(imports: ImportedName[], module: ModulePieces, typescript: boolean): void {
  if (typescript) {
    addImport(imports, { name: 'PluginInput', isType: true, source: PACKAGE_NAME })
    if (module.views !== null) {
      addImport(imports, { name: 'ViewOptions', isType: true, source: PACKAGE_NAME })
    }
  }
}

/*
The views as a constant, which the plugin then takes, typed in TypeScript. PluginInput types a view as
its options or a component, and where the component type resolves to `any` (as under the monorepo's
`pnpm dev`), that union leaves each view's callbacks untyped. The typed constant types them in any case
and checks the options, back to TypeScript 4.8 (`satisfies` needs 4.9). Its entries move out one level.
JavaScript has the same constant, since its forks are diffed from the TypeScript ones
*/
function formatViewsConst(module: ModulePieces, typescript: boolean): string {
  if (module.views === null) {
    return ''
  }
  const body = module.views.replace(/\s*$/, '').replace(/\n {2}/g, '\n')
  return `const views${typescript ? ': Record<string, ViewOptions>' : ''} = {${body}\n}\n\n`
}

function formatPlugin(varName: string, module: ModulePieces, typescript: boolean): string {
  const lines = [
    `const ${varName}${typescript ? ': PluginInput' : ''} = {`,
    `  name: '${module.pluginName}',`,
  ]
  if (module.optionDefaults !== null) {
    lines.push(`  optionDefaults: {${module.optionDefaults.replace(/\s*$/, '')}`, '  },')
  }
  if (module.views !== null) {
    lines.push('  views,')
  }
  lines.push('}')
  return lines.join('\n')
}
