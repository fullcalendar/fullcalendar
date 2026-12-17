import { EditableCode } from './edits.ts'
import type { ThemeStylesheet } from './fork-file.ts'
import { buildModuleNames } from './module-names.ts'
import type { NormalizedOptions } from './options.ts'

// a class in the build's stylesheet (fork-file.ts), its name escaped as in a selector
const CLASS_MARK_RE = /\{\{([^}]+)\}\}/g

export interface ForkStylesheet {
  fileName: string
  css: string
  classNames: string[] // the stock classes its rules select, the same the fork's code uses
  classless: string // the rules a CSS module can't hold, for the caller to put elsewhere
  moduleNames: Map<string, string> | null // css-modules: each class's name in the module
}

/*
The fork's theme.css (`--styling css`) or theme.module.css (`css-modules`): the stock rules it uses,
their classes renamed.
- css: every class gets the prefix. The build checks no class starts with a digit, which a selector
  escapes, so the prefix goes before the escaped name as it is
- css-modules: every class becomes a camelCase name (module-names.ts), worked out from all of the
  stylesheet's classes, in order, so a class's name doesn't depend on the framework or on --no-scheduler
*/
export function writeStylesheet(sheet: ThemeStylesheet, options: NormalizedOptions): ForkStylesheet {
  const isModule = options.styling === 'css-modules'
  const s = new EditableCode(sheet.css)
  if (!options.scheduler) {
    s.apply(sheet.edits.noScheduler)
  }
  if (isModule) {
    s.apply(sheet.edits.cssModules)
  }
  const css = s.toString()
  const moduleNames = isModule ? buildModuleNames(readClassNames(sheet.css), options.theme) : null

  return {
    fileName: isModule ? 'theme.module.css' : 'theme.css',
    css: css.replace(CLASS_MARK_RE, (_mark, escapedName: string) => (
      moduleNames ? moduleNames.get(unescapeIdent(escapedName))! : options.prefix + escapedName
    )),
    classNames: readClassNames(css),
    classless: isModule ? sheet.classless : '',
    moduleNames,
  }
}

/*
The stylesheet's classes, in order, unescaped
*/
export function readClassNames(css: string): string[] {
  return [...new Set([...css.matchAll(CLASS_MARK_RE)].map((match) => unescapeIdent(match[1])))]
}

export function unescapeIdent(text: string): string {
  return text.replace(/\\([0-9a-fA-F]{1,6}[ \t\n]?|.)/g, (_, escaped: string) => (
    /^[0-9a-fA-F]/.test(escaped)
      ? String.fromCodePoint(parseInt(escaped, 16))
      : escaped
  ))
}
