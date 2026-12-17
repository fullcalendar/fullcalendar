import type { EditableCode } from '../core/edits.ts'
import { fitWidth, indentLater } from '../core/text.ts'
import type { PluginSection, PropChunk } from './theme-source.ts'

/*
One of the theme's options, cut out of the stock source's plugin object so a component can write it
its own way: as a JSX prop (React, Preact), or in an options object (Vue, Angular). The comments and
blank lines before it come with it, and every line is without the source's indentation.
*/
export interface OptionEntry {
  leading: string[] // the lines before it: blank, or comments, ex: a section's heading
  key: string
  value: string // its code, transformed. Lines after the first are indented from the option's column
}

export function readEntries(s: EditableCode, section: PluginSection, include: (prop: PropChunk) => boolean): OptionEntry[] {
  const code = s.original
  const entries: OptionEntry[] = []

  for (const prop of section.props) {
    if (!include(prop)) {
      continue
    }
    if (!prop.node) {
      throw new Error(`The theme's ${prop.key || 'spread'} isn't a plain property`)
    }
    const column = prop.node.start - (code.lastIndexOf('\n', prop.node.start - 1) + 1)
    const lines = s.slice(prop.chunkStart, prop.node.start).split('\n')
    if (lines[0].trim()) {
      throw new Error(`A comment after an option, before ${prop.key}, which a fork would lose`)
    }
    lines.shift() // the end of the line before
    lines.pop() // the option's own indentation

    entries.push({
      leading: lines.map((line) => dedent(line, column)),
      key: code.slice(prop.node.key.start, prop.node.key.end),
      value: s.slice(prop.node.value.start, prop.node.value.end)
        .split('\n')
        .map((line, i) => (i ? dedent(line, column) : line))
        .join('\n'),
    })
  }

  return entries
}

function dedent(line: string, column: number): string {
  const indent = line.match(/^ */)![0].length
  if (line.trim() && indent < column) {
    throw new Error(`A line indented less than its option: ${line}`)
  }
  return line.slice(Math.min(indent, column))
}

/*
Writes entries as an object's properties, each line indented
*/
export function formatObjectEntries(entries: OptionEntry[], indent: string): string {
  return entries.map((entry) => [
    ...formatLeading(entry.leading, indent),
    `${indent}${entry.key}: ${indentLater(entry.value, indent)},`,
  ].join('\n')).join('\n')
}

/*
Writes entries as JSX props: a plain string as `key="…"`, anything else as `key={…}`
*/
export function formatJsxEntries(entries: OptionEntry[], indent: string): string {
  return entries.map((entry) => {
    const string = entry.value.match(/^'([^'"\\]*)'$/)
    const value = string ? `"${string[1]}"` : `{${indentLater(entry.value, indent)}}`
    return [...formatLeading(entry.leading, indent), `${indent}${entry.key}=${value}`].join('\n')
  }).join('\n')
}

function formatLeading(lines: string[], indent: string): string[] {
  return lines.map((line) => fitWidth(line ? indent + line : ''))
}

/*
An object's code with a spread added as its last property, ex: `...userViews?.dayGrid`. Code that
isn't an object literal, like a shared const, is spread into one first.
*/
export function spreadLast(objectCode: string, spread: string): string {
  if (!objectCode.startsWith('{')) {
    return `{ ...${objectCode}, ${spread} }`
  }
  const lines = objectCode.split('\n')
  if (lines.length < 2) {
    return objectCode.replace(/\s*\}$/, `, ${spread} }`)
  }
  if (lines[lines.length - 1] !== '}') {
    throw new Error(`Expected an object's closing brace on a line of its own: ${objectCode.slice(-40)}`)
  }
  const last = lines.length - 2
  if (!/[,{]$/.test(lines[last])) {
    lines[last] += ','
  }
  lines.splice(lines.length - 1, 0, `  ${spread},`)
  return lines.join('\n')
}

/*
The heading before a component's `views`, which the stock source doesn't need, since its views are
an object of their own
*/
export const VIEWS_LEADING = ['', '/* View-Specific Options', '-'.repeat(93) + ' */', '']
