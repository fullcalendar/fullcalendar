import type { Edit } from '../core/edits.ts'
import type { ForkFile } from '../core/fork-file.ts'
import type { MuiStockComponent } from '../core/types.ts'
import { type Node, collectReferences, parseModule } from './ast.ts'
import { findClassStrings } from './class-strings.ts'
import { packClassStrings } from './pack.ts'
import { useSingleQuotes } from './quotes.ts'
import { RecordingCode } from './recording.ts'
import { removeStatement, stripTypes } from './strip-types.ts'
import { getTailwindEdits } from './tailwind.ts'

/*
The files a fork is made of, by their names in theming/ui-mui/src/<theme>/, with their names in the
fork, and whether only the scheduler uses them
*/
const FORK_FILES: [string, string, boolean][] = [
  ['EventCalendarNoPlugins', 'EventCalendar', false],
  ['SchedulerNoPlugins', 'Scheduler', true],
  ['EventCalendarFrame', 'EventCalendarFrame', false],
  ['EventCalendarToolbar', 'EventCalendarToolbar', false],
  ['EventCalendarViews', 'EventCalendarViews', false],
  ['SchedulerViews', 'SchedulerViews', true],
  ['icons', 'icons', false],
]

// the stock components, and the fork's that takes each one's place
const STOCK_COMPONENTS: [string, string][] = [
  ['EventCalendar', 'EventCalendar'],
  ['ResourceTimeline', 'Scheduler'],
  ['ResourceTimeGrid', 'Scheduler'],
]

/*
Reads one MUI theme, theming/ui-mui/src/<theme>/, from @fullcalendar/mui's source: `readFile` gives a
file of its folder by name, ex: 'icons.tsx'. Unlike the other frameworks' themes, it's a set of React
components, so a fork is those files with their classes transformed (core/fork-file.ts), not a plugin
cut into components. The files are the ones under the stock components: EventCalendarNoPlugins and
SchedulerNoPlugins, internal to the package, are written as EventCalendar and Scheduler
*/
export function prepareMuiTheme(readFile: (fileName: string) => string): { files: ForkFile[], stock: MuiStockComponent[] } {
  return {
    files: FORK_FILES.map(([stockName, name, scheduler]) => prepareFile(readFile(stockName + '.tsx'), name, scheduler)),
    stock: STOCK_COMPONENTS.map(([name, fork]) => readStockComponent(readFile(name + '.tsx'), name, fork)),
  }
}

function prepareFile(source: string, name: string, scheduler: boolean): ForkFile {
  // the internal names, never the fork's, ex: EventCalendarNoPluginsProps becomes EventCalendarProps
  const renamed = source
    .replace(/\bEventCalendarNoPlugins/g, 'EventCalendar')
    .replace(/\bSchedulerNoPlugins/g, 'Scheduler')
  if (/NoPlugins/.test(renamed)) {
    throw new Error(`${name}: "NoPlugins" is left in it`)
  }
  const code = useSingleQuotes(withoutReactImport(renamed), true)
  const ast = parseModule(code, true)
  const found = findClassStrings(code, ast)
  const strings = found.map((item) => item.string)
  // MUI's Classic has none of the stock Classic's size variables to replace
  const tailwind = getTailwindEdits(code, ast, found, { dropResets: true, replacements: [] })
  if (tailwind.warnings.length) {
    throw new Error(`${name}'s Tailwind transform warns: ${tailwind.warnings.join('. ')}`)
  }
  const fileName = name + '.tsx'

  return {
    name: fileName,
    scheduler,
    code,
    prefixAt: [], // every class is in the strings
    classStrings: packClassStrings(strings),
    edits: {
      tailwind: tailwind.edits,
      cssModules: [], // the imports its lookups need, once the build has the module's names (fork-files.ts)
      javascript: getTypeEdits(code, ast),
    },
  }
}

/*
The stock MUI package builds for React's classic JSX runtime, which reads `React`. A fork is for the
automatic one, as the other React forks are, and as Vite's, Next.js's and React's own templates set
up, so `import React` goes when nothing else reads it: TypeScript's `noUnusedLocals` would refuse it
*/
export function withoutReactImport(code: string): string {
  // `React` read anywhere but its import (`React.ReactNode`, `const { useId } = React`) keeps it
  for (const statement of parseModule(code, true).body as Node[]) {
    if (statement.type !== 'ImportDeclaration' && collectReferences(statement).has('React')) {
      return code
    }
  }
  return code
    .replace(/^import React from 'react'\n/m, '')
    .replace(/^import React, \{ ([^}]*) \} from 'react'$/m, (_line, names: string) => {
      const items = names.split(', ')
      return items.every((item) => item.startsWith('type '))
        ? `import type { ${items.map((item) => item.slice(5)).join(', ')} } from 'react'`
        : `import { ${names} } from 'react'`
    })
}

/*
TypeScript to JavaScript: the types stripped (strip-types.ts), and the names imported only as types,
which the MUI sources import without `import type`, taken out of their imports
*/
function getTypeEdits(code: string, ast: Node): Edit[] {
  const s = new RecordingCode(code)
  stripTypes(ast, s)

  // what the code reads once its types are gone
  const used = new Set<string>()
  for (const statement of parseModule(s.toString(), true).body as Node[]) {
    if (statement.type !== 'ImportDeclaration') {
      for (const name of collectReferences(statement)) {
        used.add(name)
      }
    }
  }

  for (const statement of ast.body as Node[]) {
    if (statement.type !== 'ImportDeclaration' || statement.importKind === 'type') {
      continue
    }
    const specifiers = statement.specifiers as Node[]
    // `type X` always goes, whatever else is named X; a plain name, when nothing reads it
    const unused = specifiers.filter((item) => (
      item.type === 'ImportSpecifier' && (item.importKind === 'type' || !used.has(item.local.name))
    ))
    if (!unused.length) {
      continue
    }
    const kept = specifiers.filter((item) => !unused.includes(item))
    if (!kept.length) {
      removeStatement(s, statement)
      continue
    }
    const defaultName = kept.find((item) => item.type === 'ImportDefaultSpecifier')?.local.name
    const named = kept.filter((item) => item.type === 'ImportSpecifier').map((item) => code.slice(item.start, item.end))
    const isMultiline = code.slice(statement.start, statement.source.start).includes('\n')
    const braces = !named.length
      ? ''
      : isMultiline
        ? '{\n' + named.map((item) => `  ${item},`).join('\n') + '\n}'
        : `{ ${named.join(', ')} }`
    s.overwrite(statement.start, statement.source.start, `import ${[defaultName, braces].filter(Boolean).join(', ')} from `)
  }

  return s.edits
}

/*
A stock component's plugins, in its `plugins` list's order, default views and nav links, from its imports
and its constants
*/
function readStockComponent(code: string, name: string, fork: string): MuiStockComponent {
  // in the order the component passes them, which the app's `plugins` should keep
  const modules = new Map([...code.matchAll(/^import (\w+Plugin) from '([^']+)'$/gm)].map((match) => [match[1], match[2]]))
  const list = code.match(/^const plugins(?:: \w+\[\])? = \[([^\]]*)\]/m)
  const plugins = list ? [...list[1].matchAll(/\w+/g)].map((match) => modules.get(match[0])!) : []
  if (plugins.some((module) => !module)) {
    throw new Error(`The stock ${name}'s plugins list names a plugin it doesn't import`)
  }
  const views = code.match(/^const defaultAvailableViews = \[([^\]]*)\]/m)
  const day = code.match(/^const navLinkDayClick = '([^']+)'$/m)
  const week = code.match(/^const navLinkWeekClick = '([^']+)'$/m)
  if (!plugins.length || !views || !day || !week) {
    throw new Error(`The stock ${name}'s plugins, default views or nav links can't be read`)
  }
  return {
    name,
    fork,
    plugins,
    availableViews: [...views[1].matchAll(/'([^']+)'/g)].map((match) => match[1]),
    navLinks: [day[1], week[1]],
  }
}
