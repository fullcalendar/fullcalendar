import type { ClassString } from '../core/class-strings.ts'
import {
  type ModuleTransform,
  escapeString,
  getLineAround,
  getWords,
  toLookup,
  transformClassStrings as writeModuleLookups,
  wrapList,
} from '../core/class-tokens.ts'
import type { EditableCode } from '../core/edits.ts'
import { MAX_LINE_LENGTH } from '../core/text.ts'
import { isClassName } from '../templates/class-name.generated.ts'

/*
The class-token transforms, as the build runs them to assemble a theme's forks (assemble.ts): what each
styling method does to the classes in a theme's code and in its content markup.
- prefix (`--styling css`): every class gets the prefix, as its rule in theme.css does
- module (`--styling css-modules`): every class becomes a lookup in the CSS module, by its camelCase
  name (core/module-names.ts): `styles.hoverBgMuted`. In the code, a fork does this itself
  (core/class-tokens.ts)
- tailwind: the reset classes go, since Preflight supplies them, and Classic's size variables become
  plain utilities. In the code, this is worked out on the parsed source (tailwind.ts). Only the
  markup's is done here
*/
export type ClassTransform =
  | { kind: 'prefix', prefix: string }
  | ({ kind: 'module' } & ModuleTransform)
  | { kind: 'tailwind', dropResets: boolean, replacements: [string, string][] }

export const RESET_CLASS_NAMES = ['root-reset', 'button-reset', 'link-reset']

/*
Every class the code uses, in the strings `isIncluded` keeps
*/
export function collectClassNames(
  code: string,
  strings: ClassString[],
  isIncluded: (pos: number) => boolean = () => true,
): Set<string> {
  const classNames = new Set<string>()
  for (const string of strings) {
    if (isIncluded(string.start)) {
      for (const words of getWords(code, string)) {
        for (const word of words) {
          if (isClassName(word)) {
            classNames.add(word)
          }
        }
      }
    }
  }
  return classNames
}

/*
The prefix and CSS-module transforms, on the theme's code
*/
export function transformClassStrings(
  strings: ClassString[],
  s: EditableCode,
  transform: Exclude<ClassTransform, { kind: 'tailwind' }>,
): void {
  if (transform.kind === 'prefix') {
    for (const string of strings) {
      writeWords(s, string, getWords(s.original, string).map((words) => (
        prefixClasses(words, transform.prefix)
      )))
    }
  } else {
    writeModuleLookups(strings, s, transform)
  }
}

export function writeWords(s: EditableCode, string: ClassString, newWords: string[][]): void {
  const code = s.original
  if (!string.expressions) {
    const text = newWords[0].join(' ')
    if (text !== code.slice(string.texts[0].start, string.texts[0].end)) {
      s.overwrite(string.start + 1, string.end - 1, escapeString(text, code[string.start]))
    }
  } else {
    string.texts.forEach((quasi, i) => {
      const text = newWords[i].join(' ')
      if (text !== code.slice(quasi.start, quasi.end)) {
        if (quasi.start === quasi.end) {
          s.appendLeft(quasi.start, escapeTemplate(text))
        } else {
          s.overwrite(quasi.start, quasi.end, escapeTemplate(text))
        }
      }
    })

    // a template literal that's now just `${x}` becomes x
    if (newWords.every((words) => !words.join(' ')) && string.expressions.length === 1) {
      const expression = string.expressions[0]
      s.remove(string.start, expression.start)
      s.remove(expression.end, string.end)
    }
  }
}

function escapeTemplate(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
}

/*
Each class with the prefix, the other words as they are
*/
function prefixClasses(words: string[], prefix: string): string[] {
  return words.map((word) => (isClassName(word) ? prefix + word : word))
}

/*
A CSS-module fork's parts for a run of words: each class's lookup, and each other word as a string
*/
function toModuleParts(words: string[], transform: ModuleTransform): string[] {
  return words.filter(Boolean).map((word) => (
    isClassName(word) ? toLookup(transform.stylesVar, transform.getName(word)) : `'${escapeString(word, '\'')}'`
  ))
}

/*
One quasi's words, Tailwind-ready: the replacement runs swapped, then the resets dropped. The empty
words at a quasi's ends, where it meets a `${}`, stay, so the spaces around the `${}` do too.
*/
export function toTailwind(words: string[], transform: { dropResets: boolean, replacements: [string, string][] }): string[] {
  let result = words

  for (const [from, to] of transform.replacements) {
    result = replaceRun(result, from.split(' '), to ? to.split(' ') : [])
  }

  if (transform.dropResets) {
    result = result.filter((word) => !RESET_CLASS_NAMES.includes(word))
  }

  return result
}

function replaceRun(words: string[], run: string[], replacement: string[]): string[] {
  for (let i = 0; i + run.length <= words.length; i++) {
    if (run.every((word, j) => words[i + j] === word)) {
      return [
        ...words.slice(0, i),
        ...replacement,
        ...replaceRun(words.slice(i + run.length), run, replacement),
      ]
    }
  }
  return words
}

/*
The class-token transform for a Vue or Angular fork's content markup: each `class="…"` attribute's
classes, as the code's strings get them. With CSS modules (Vue only), the attribute becomes a bound
`:class` of lookups. A Tailwind attribute left empty goes, with its line when it had one. The strings
in a bound class get their classes transformed too (transformBoundClasses).
*/
export function transformMarkupClasses(
  markup: string,
  transform: ClassTransform,
  indentAfter = '', // what the template adds to each line, for measuring them
): { text: string, classNames: Set<string> } {
  const classNames = new Set<string>()
  const lines: string[] = []

  markup = transformBoundClasses(markup, transform, classNames, MAX_LINE_LENGTH - indentAfter.length)

  for (const line of markup.split('\n')) {
    const newLine = line.replace(/(\s)class="([^"]*)"/g, (match, space: string, value: string) => {
      const words = value.split(' ')
      for (const word of words) {
        if (isClassName(word)) {
          classNames.add(word)
        }
      }

      if (transform.kind === 'prefix') {
        return `${space}class="${prefixClasses(words, transform.prefix).join(' ')}"`
      }
      if (transform.kind === 'module') {
        const parts = toModuleParts(words, transform)
        if (parts.length === 1) {
          return `${space}:class="${parts[0]}"`
        }
        const attribute = `${space}:class="[${parts.join(', ')}]"`
        // an attribute on its own line, too long for it, gets a line per few lookups
        const width = MAX_LINE_LENGTH - indentAfter.length
        if (parts.length > 1 && line.trim() === match.trim() && line.length - match.length + attribute.length > width) {
          const indent = line.match(/^\s*/)![0]
          return `${space}:class="[\n${wrapList(parts, indent + '  ', width)},\n${indent}]"`
        }
        return attribute
      }
      const text = toTailwind(words, transform).join(' ').trim()
      return text ? `${space}class="${text}"` : ''
    })

    if (newLine.trim() || !line.trim()) {
      lines.push(newLine)
    }
  }

  return { text: lines.join('\n'), classNames }
}

/*
The strings in each bound class, `:class="…"` or `[class]="…"`, ex: a button icon's
`[iconClass, name === 'prev' ? 'rotate-90' : '-rotate-90']`. As in the code, every string is a class
string, and `isClassName` decides which of its words are classes, so `'prev'` stays. With CSS modules,
a string with classes becomes their lookup, or an array of them (Vue takes nested arrays), which gets
a line per few lookups when it's too long for its own line.
*/
function transformBoundClasses(
  markup: string,
  transform: ClassTransform,
  classNames: Set<string>,
  width: number,
): string {
  return markup.replace(/(\s(?::class|\[class\])=")([^"]*)"/g, (_match, start: string, value: string, offset: number) => {
    const valueStart = offset + start.length
    const newValue = value.replace(/'([^'\\]*)'/g, (string, text: string, stringOffset: number) => {
      const words = text.split(' ')
      if (!words.some(isClassName)) {
        return string
      }
      for (const word of words) {
        if (isClassName(word)) {
          classNames.add(word)
        }
      }

      if (transform.kind === 'prefix') {
        return `'${prefixClasses(words, transform.prefix).join(' ')}'`
      }
      if (transform.kind === 'tailwind') {
        return `'${toTailwind(words, transform).join(' ')}'`
      }

      const parts = toModuleParts(words, transform)
      if (parts.length === 1) {
        return parts[0]
      }
      const array = `[${parts.join(', ')}]`

      // the line the string is on, in the markup
      const stringStart = valueStart + stringOffset
      const stringEnd = stringStart + string.length
      const { before, after } = getLineAround(markup, stringStart, stringEnd)

      // a string with its own line (after a ternary's `?` or `:`, if any), too long for it
      if ((before + array + after).length > width && /^\s*([?:] )?$/.test(before) && /^,?$/.test(after)) {
        const indent = before.match(/^\s*/)![0] + (before.trim() ? '  ' : '')
        return `[\n${wrapList(parts, indent + '  ', width)},\n${indent}]`
      }
      return array
    })
    return start + newValue + '"'
  })
}
