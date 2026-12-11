import type { ClassString } from './class-strings.ts'
import type { EditableCode } from './edits.ts'
import { isClassName } from '../templates/class-name.generated.ts'
import { MAX_LINE_LENGTH } from './text.ts'

/*
The CSS-module transform of a fork's code (`--styling css-modules`): every class becomes a lookup in the
CSS module, by its camelCase name (module-names.ts), ex: `styles.hoverBgMuted`. The other stylings, and
the markup's lookups, are the same for every fork of a theme, so the build works them out and a fork
replays its edits (src/prepare/fork-files.ts). This one depends on names a fork works out from its
stylesheet, so it runs when forking.

The class strings are those the build visits when it renames the stock themes' classes
(standard/scripts/src/pkg/utils/rollup-plugins-theming.ts): every string literal and template literal
outside the imports, split on spaces, with `isClassName` deciding which words are classes. So a fork
styles exactly what the stock theme does. The build finds them (src/prepare/class-strings.ts).
*/
export interface ModuleTransform {
  getName: (className: string) => string
  stylesVar: string
}

// the variable a css-modules fork's code reads its classes from, the module it imports
export const STYLES_VAR = 'styles'

/*
Each class string becomes the lookups of its classes. A string inside a template literal's ${} goes
first, so the template's rewrite takes in its lookups
*/
export function transformClassStrings(strings: ClassString[], s: EditableCode, transform: ModuleTransform): void {
  for (const string of [...strings].reverse()) {
    writeModuleLookups(s, string, transform)
  }
}

/*
A class string's words, per run of text, split on single spaces as the build splits them. The build
checks the strings have no escapes, so their code is their text.
*/
export function getWords(code: string, string: ClassString): string[][] {
  return string.texts.map((text) => code.slice(text.start, text.end).split(' '))
}

/*
Where each class in the strings starts, for a css fork's prefix
*/
export function getClassStarts(code: string, strings: ClassString[]): number[] {
  const starts: number[] = []
  for (const string of strings) {
    for (const text of string.texts) {
      let pos = text.start
      for (const word of code.slice(text.start, text.end).split(' ')) {
        if (isClassName(word)) {
          starts.push(pos)
        }
        pos += word.length + 1
      }
    }
  }
  return starts
}

export function escapeString(text: string, quote: string): string {
  return text.replace(/\\/g, '\\\\').replaceAll(quote, '\\' + quote)
}

/*
A class string becomes the lookups of its classes, joined by `joinClassNames()` when there's more than
one. When the string is already an argument of `joinClassNames()`, its lookups become arguments of
their own. Words that aren't classes stay strings, and a template literal's `${}`s stay as they are.
*/
function writeModuleLookups(s: EditableCode, string: ClassString, transform: ModuleTransform): void {
  const code = s.original
  const words = getWords(code, string)
  const parts: string[] = []
  let plainWords: string[] = []

  function flushPlainWords() {
    if (plainWords.length) {
      parts.push(`'${escapeString(plainWords.join(' '), '\'')}'`)
      plainWords = []
    }
  }

  words.forEach((quasiWords, i) => {
    for (const word of quasiWords) {
      if (isClassName(word)) {
        flushPlainWords()
        parts.push(toLookup(transform.stylesVar, transform.getName(word)))
      } else if (word) {
        plainWords.push(word)
      }
    }
    if (string.expressions && i < string.expressions.length) {
      const expression = string.expressions[i]
      if (quasiWords[quasiWords.length - 1] !== '' || words[i + 1]?.[0] !== '') {
        throw new Error(`A template literal joins a class to an expression: ${code.slice(string.start, string.end)}`)
      }
      flushPlainWords()
      parts.push(s.slice(expression.start, expression.end))
    }
  })
  flushPlainWords()

  // the line the string is on, to keep the lookups from running past MAX_LINE_LENGTH
  const { before, after } = getLineAround(code, string.start, string.end)
  const indent = before.match(/^\s*/)![0]
  const fits = (text: string) => (before + text + after).length <= MAX_LINE_LENGTH

  let replacement: string

  if (string.context === 'join') {
    replacement = parts.join(', ')
    if (!fits(replacement) && !before.trim()) { // the argument has its own line
      replacement = wrapList(parts, indent).slice(indent.length)
    }
  } else {
    if (parts.length === 1) {
      replacement = parts[0]
    } else {
      replacement = `joinClassNames(${parts.join(', ')})`
      // only when the string ends its line, or a JSX prop's `{}`: a line the stock source keeps long
      // stays long
      if (!fits(string.context === 'jsx' ? `{${replacement}}` : replacement) && /^[,}]?$/.test(after.trim())) {
        replacement = `joinClassNames(\n${wrapList(parts, indent + '  ')},\n${indent})`
      }
    }
    if (string.context === 'jsx') {
      replacement = `{${replacement}}`
    }
  }

  s.overwrite(string.start, string.end, replacement)
}

/*
Items separated by commas, as many to a line as fit in `width`, each line indented
*/
export function wrapList(items: string[], indent: string, width = MAX_LINE_LENGTH): string {
  const lines: string[] = []
  let line = indent + items[0]
  for (const item of items.slice(1)) {
    if ((line + ', ' + item + ',').length <= width) {
      line += ', ' + item
    } else {
      lines.push(line + ',')
      line = indent + item
    }
  }
  lines.push(line)
  return lines.join('\n')
}

/*
The text before and after a range, on the line it's on
*/
export function getLineAround(text: string, start: number, end: number): { before: string, after: string } {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1
  const lineEnd = text.indexOf('\n', end)
  return { before: text.slice(lineStart, start), after: text.slice(end, lineEnd === -1 ? text.length : lineEnd) }
}

/*
A class's lookup in the CSS module, by its name: `styles.name`, or in brackets for a name that isn't an
identifier (module-names.ts makes none)
*/
export function toLookup(stylesVar: string, name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? `${stylesVar}.${name}` : `${stylesVar}['${escapeString(name, '\'')}']`
}
