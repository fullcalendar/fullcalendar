import type { ClassString } from '../core/class-strings.ts'
import type { Edit } from '../core/edits.ts'
import type { ForkFile } from '../core/fork-file.ts'
import { getClassStarts } from '../core/class-tokens.ts'
import { writeForkFile } from '../core/generate.ts'
import { parseModule } from './ast.ts'
import { type AssembleOptions, assembleFork } from './assemble.ts'
import { findClassStrings } from './class-strings.ts'
import { CLASSIC_SIZES_TO_PLAIN } from './classic-sizes.ts'
import { diffEdits } from './diff.ts'
import { packClassStrings, packPositions } from './pack.ts'
import type { ThemeSource } from './theme-source.ts'
import type { ForkWriter } from './writers/writer.ts'

// where the css fork's prefix goes, in the files the build writes to find it. No source has it
const PREFIX_MARK = '\u0001'

const STYLES_IMPORT = 'import styles from \'./theme.module.css\''

/*
A stock theme's fork for one framework, as it ships (core/fork-file.ts): each file as the css fork in
TypeScript has it, before its prefix, and the edits to every other fork, worked out by writing each
one (assemble.ts) and diffing it with that file. `moduleNames` are the CSS module's names for the
theme's classes, as a fork works them out from its stylesheet.

Each file's every fork is checked against the writers' (checkForkFile()), so a pair of edits that
don't go together fails the build, not a fork.
*/
export function prepareForkFiles(
  writer: ForkWriter,
  source: ThemeSource,
  theme: string,
  moduleNames: Map<string, string>,
): ForkFile[] {
  const { adapter } = writer
  const hasModules = adapter.stylings.includes('css-modules')
  const write = (options: Partial<AssembleOptions>) => writeFork(writer, source, theme, { moduleNames, ...options })
  const { marked, withoutScheduler } = writeCssForks(writer, source, theme)
  const tailwind = write({ styling: 'tailwind' })
  const cssModules = hasModules ? write({ styling: 'css-modules' }) : null
  const javascript = adapter.typescriptOnly ? null : {
    css: write({ typescript: false }),
    tailwind: write({ styling: 'tailwind', typescript: false }),
  }
  const joinClassNamesSource = writer.importSources?.joinClassNames || adapter.packageName

  return Object.entries(marked).map(([name, markedCode]) => {
    // the file without the scheduler is the same, or isn't there
    const scheduler = !(name in withoutScheduler)
    if (!scheduler && withoutScheduler[name] !== markedCode) {
      throw new Error(`${theme}'s ${name} isn't the same without the scheduler`)
    }
    const { code, positions } = takeMarks(markedCode)
    const jsName = getJavaScriptName(name)
    const classStrings = hasModules ? findFileClassStrings(name, code) : null
    const file: ForkFile = {
      name,
      scheduler,
      code,
      classStrings: classStrings && packClassStrings(classStrings),
      prefixAt: packPositions(getOtherPositions(name, positions, getClassStarts(code, classStrings || []))),
      edits: {
        tailwind: diffEdits(code, tailwind[name]),
        cssModules: hasModules ? diffEdits(code, cssModules![name]) : [],
        // diffed with the prefix marks in, and each string whole, so a class string is never taken for
        // text that isn't one
        javascript: javascript ? unmarkEdits(diffEdits(markedCode, javascript.css[jsName], true), markedCode) : [],
      },
    }
    if (hasModules) {
      file.edits.cssModules.push(...getModuleImportEdits(file, moduleNames, joinClassNamesSource))
    }

    checkForkFile(file, moduleNames, {
      tailwind: tailwind[name],
      css: markedCode,
      javascript: javascript && { tailwind: javascript.tailwind[jsName], css: javascript.css[jsName] },
    })
    return file
  })
}

/*
Each fork of a file is the writers', for Tailwind and css (its prefix marked), in TypeScript and
JavaScript. A css-modules fork makes its own lookups, so its are only checked to be the same in both
languages, and their file to import what they read. With no writers' forks (MUI's files, which are the
stock ones), only the css-modules fork is checked
*/
export function checkForkFile(
  file: ForkFile,
  moduleNames: Map<string, string>,
  written: { tailwind: string, css: string, javascript: { tailwind: string, css: string } | null } | null,
): void {
  const lookups: string[] = []
  for (const typescript of file.edits.javascript.length || written?.javascript ? [true, false] : [true]) {
    const language = typescript ? 'TypeScript' : 'JavaScript'
    const expected = written && (typescript ? written : written.javascript!)
    if (expected && writeForkFile(file, { styling: 'tailwind', typescript, prefix: null }, null) !== expected.tailwind) {
      throw new Error(`${file.name}'s Tailwind fork in ${language} isn't the writers'`)
    }
    if (expected && writeForkFile(file, { styling: 'css', typescript, prefix: PREFIX_MARK }, null) !== expected.css) {
      throw new Error(`${file.name}'s css fork in ${language} isn't the writers'`)
    }
    if (file.classStrings) {
      const code = writeForkFile(file, { styling: 'css-modules', typescript, prefix: null }, moduleNames)
      lookups.push([...code.matchAll(/\bstyles\.\w+/g)].join())
      if (/\bjoinClassNames\(/.test(code) && !importsJoinClassNames(code)) {
        throw new Error(`${file.name}'s css-modules fork in ${language} calls joinClassNames without importing it`)
      }
      if (/\bstyles[.[]/.test(code) !== code.includes(STYLES_IMPORT)) {
        throw new Error(`${file.name}'s css-modules fork in ${language} imports its stylesheet, or reads it, but not both`)
      }
    }
    if (!typescript) {
      for (const styling of ['tailwind', 'css', ...(file.classStrings ? ['css-modules' as const] : [])] as const) {
        checkJavaScript(file.name, writeForkFile(file, { styling, typescript, prefix: 'x-' }, moduleNames))
      }
    }
  }
  if (lookups.length === 2 && lookups[0] !== lookups[1]) {
    throw new Error(`${file.name}'s css-modules fork has other lookups in JavaScript than in TypeScript`)
  }
}

/*
What a css-modules fork's file imports for its lookups, after the file's own imports (in a .vue file,
its first script's): `joinClassNames`, when the lookups call it and the file doesn't import it yet, and
the stylesheet, when the file reads it
*/
export function getModuleImportEdits(file: ForkFile, moduleNames: Map<string, string>, joinClassNamesSource: string): Edit[] {
  const code = writeForkFile(file, { styling: 'css-modules', typescript: true, prefix: null }, moduleNames)
  const lines: string[] = []
  if (/\bjoinClassNames\(/.test(code) && !importsJoinClassNames(code)) {
    lines.push(`import { joinClassNames } from '${joinClassNamesSource}'`)
  }
  if (/\bstyles[.[]/.test(code)) {
    lines.push(STYLES_IMPORT)
  }
  return lines.length ? [['p', getImportsEnd(file.name, file.code), lines.join('\n') + '\n']] : []
}

/*
A JavaScript fork parses as JavaScript: no type is left in it (in a .vue file, in its scripts)
*/
function checkJavaScript(name: string, code: string): void {
  try {
    for (const script of getScripts(name, code)) {
      parseModule(script.text, name.endsWith('x'), false)
    }
  } catch (error) {
    throw new Error(`${name}'s JavaScript fork isn't JavaScript: ${(error as Error).message}`)
  }
}

function importsJoinClassNames(code: string): boolean {
  return /^import (?:[^;'"]*?[{,\s])?joinClassNames[\s,}][^;'"]*? from /m.test(code)
}

/*
The classes a fork's code uses, with and without the scheduler, for its stylesheet (stylesheets.ts)
*/
export function readForkClasses(writer: ForkWriter, source: ThemeSource, theme: string): { used: Set<string>, usedWithoutScheduler: Set<string> } {
  const { marked, withoutScheduler } = writeCssForks(writer, source, theme)
  return {
    used: new Set(Object.values(marked).flatMap(readMarkedClasses)),
    usedWithoutScheduler: new Set(Object.values(withoutScheduler).flatMap(readMarkedClasses)),
  }
}

/*
The css forks in TypeScript, with and without the scheduler, their prefix marked
*/
function writeCssForks(writer: ForkWriter, source: ThemeSource, theme: string) {
  return {
    marked: writeFork(writer, source, theme, {}),
    withoutScheduler: writeFork(writer, source, theme, { scheduler: false }),
  }
}

function writeFork(writer: ForkWriter, source: ThemeSource, theme: string, options: Partial<AssembleOptions>): Record<string, string> {
  if (source.code.includes(PREFIX_MARK)) {
    throw new Error(`${theme}'s source has a \\u0001, which marks the prefix`)
  }
  return assembleFork(writer, source, {
    styling: 'css',
    typescript: true,
    scheduler: true,
    prefix: PREFIX_MARK,
    moduleNames: null,
    tailwindReplacements: theme === 'classic' ? CLASSIC_SIZES_TO_PLAIN : [],
    ...options,
  })
}

/*
The file's code without the prefix marks, and where each was
*/
function takeMarks(markedCode: string): { code: string, positions: number[] } {
  const positions: number[] = []
  const parts = markedCode.split(PREFIX_MARK)
  let code = parts[0]
  for (const part of parts.slice(1)) {
    positions.push(code.length)
    code += part
  }
  return { code, positions }
}

/*
The classes after the prefix marks. A class ends at a space or the string's or attribute's quote
*/
function readMarkedClasses(markedCode: string): string[] {
  return [...markedCode.matchAll(new RegExp(`${PREFIX_MARK}([^\\s'"\`]+)`, 'g'))].map((match) => match[1])
}

/*
The strings the CSS-module transform rewrites: in a .vue file, in its scripts. A template's classes
are the build's edits
*/
function findFileClassStrings(name: string, code: string): ClassString[] {
  return getScripts(name, code).flatMap(({ start, text }) => (
    findClassStrings(text, parseModule(text, name.endsWith('.tsx'))).map(({ string }) => shiftString(string, start))
  ))
}

/*
The file's code, or a .vue file's scripts, with where each starts
*/
function getScripts(name: string, code: string): { start: number, text: string }[] {
  return name.endsWith('.vue')
    ? [...code.matchAll(/(<script[^>]*>\n)([\s\S]*?)<\/script>/g)].map((match) => ({ start: match.index! + match[1].length, text: match[2] }))
    : [{ start: 0, text: code }]
}

function shiftString(string: ClassString, by: number): ClassString {
  const shift = (range: { start: number, end: number }) => ({ start: range.start + by, end: range.end + by })
  return {
    ...shift(string),
    texts: string.texts.map(shift),
    expressions: string.expressions && string.expressions.map(shift),
    context: string.context,
  }
}

/*
The prefix's positions outside the class strings, which a fork finds itself. A class in the strings is
one the writers prefix, or the css-modules fork would look up a class the css fork leaves alone
*/
function getOtherPositions(name: string, positions: number[], classStarts: number[]): number[] {
  const inStrings = new Set(classStarts)
  const prefixed = new Set(positions)
  const unprefixed = classStarts.find((pos) => !prefixed.has(pos))
  if (unprefixed !== undefined) {
    throw new Error(`${name} has a class in its code at ${unprefixed} that its css fork doesn't prefix`)
  }
  return positions.filter((pos) => !inStrings.has(pos))
}

/*
Where a line goes after the file's last import (in a .vue file, its first script's), or at its start
*/
function getImportsEnd(name: string, code: string): number {
  let start = 0
  let end = code.length
  if (name.endsWith('.vue')) {
    const script = code.match(/<script[^>]*>\n([\s\S]*?)<\/script>/)!
    start = script.index! + script[0].indexOf('\n') + 1
    end = start + script[1].length
  }
  // the imports, and the blank lines and line comments among them, at the start
  const re = /(?:import (?:[^;'"]*? from )?'[^']*'.*|[^\S\n]*|\/\/.*)\n/y
  re.lastIndex = start
  let at = start
  for (let match = re.exec(code); match && re.lastIndex <= end; match = re.exec(code)) {
    if (match[0].startsWith('import ')) {
      at = re.lastIndex
    }
  }
  return at
}

/*
Edits of the marked code as edits of the code without its marks
*/
function unmarkEdits(edits: Edit[], markedCode: string): Edit[] {
  const marksBefore = [0]
  for (const char of markedCode) {
    marksBefore.push(marksBefore[marksBefore.length - 1] + (char === PREFIX_MARK ? 1 : 0))
  }
  const unmark = (pos: number) => pos - marksBefore[pos]
  const text = (value: string) => value.replaceAll(PREFIX_MARK, '')
  return edits.map((edit): Edit => {
    switch (edit[0]) {
      case 'o': return ['o', unmark(edit[1]), unmark(edit[2]), text(edit[3])]
      case 'r': return ['r', unmark(edit[1]), unmark(edit[2])]
      case 'a': return ['a', unmark(edit[1]), text(edit[2])]
      case 'p': return ['p', unmark(edit[1]), text(edit[2])]
    }
  })
}

function getJavaScriptName(name: string): string {
  return name.replace(/\.ts(x?)$/, '.js$1')
}
