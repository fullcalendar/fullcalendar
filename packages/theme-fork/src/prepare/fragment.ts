import { SCHEDULER_KEY_RE } from './theme-source.ts'

/*
A theme's content markup for Vue or Angular, written by hand beside the stock theme
(`content.vue`, `content.angular.html`): its `*Content` options and its button icons as slots or
`<ng-template>`s (FORK-CLI.md, section 6). A fragment has two parts:

- a `<script lang="ts">`, the declarations its markup reads, such as the classes that depend on the
  render info. They join the theme's own code after its plugin, and go through the same transforms.
  Vue keeps them in the component's module; Angular makes them the component's members, since its
  templates can only read those. Only content.vue has one: Angular's markup reads the same
- the markup: one block per content option, `<template #dayHeaderContent="info">` in Vue and
  `<ng-template #themeDayHeader let-arg>` in Angular, each starting at the first column (inside Vue's
  `<template>`, at two spaces). The button icons are one block, `#buttonIconContent` in Vue and
  `#themeButtonIcon` in Angular, which reads the button's `name`

Class strings go in `class="…"` attributes, in the script, or as single-quoted strings in a bound
`:class` or `[class]`, ex: a button icon's classes, with a condition on its `name`. The class
transforms see every class in those three places.

The build reads the fragment (readFragment()) and appends its script to the theme's source.
*/
export type FragmentKind = 'vue' | 'angular'

export interface ContentFragment {
  heading: string // the script's heading comment, ex: `/* Content\n---- */`
  units: MarkupUnit[]
}

export interface MarkupUnit {
  key: string // the option it takes the place of, ex: 'dayHeaderContent', or 'buttonIconContent'
  text: string // from its opening tag to its closing one, indented from the first column
  refs: string[] // the names its bindings read, ex: 'getDayNumberClass'
  isScheduler: boolean
}

export const BUTTON_ICON_KEY = 'buttonIconContent'

/*
The name of an Angular fork's template for a content option, ex: themeDayHeader for dayHeaderContent
*/
export function getTemplateName(key: string): string {
  return 'theme' + key.charAt(0).toUpperCase() + key.slice(1).replace(/Content$/, '')
}

/*
Reads a theme's hand-written content fragment for Vue or Angular (its format is above):
its script, which the build appends to the theme's source, its heading, and its markup's blocks. The
script is content.vue's for both, so `scriptText` is that file's text, for Angular's markup
*/
export function readFragment(
  text: string,
  kind: FragmentKind,
  scriptText = text,
): { script: string, heading: string, units: MarkupUnit[] } {
  const withoutComment = (fileText: string) => fileText.replace(/^<!--[\s\S]*?-->\s*/, '')
  const scriptRe = /^<script lang="ts">\n([\s\S]*?)<\/script>\n/
  if (scriptText !== text && scriptRe.test(withoutComment(text))) {
    throw new Error(`A ${kind} content fragment takes its script from content.vue's`)
  }
  const rest = withoutComment(text).replace(scriptRe, '')

  const scriptMatch = withoutComment(scriptText).match(scriptRe)
  let script = ''
  let heading = ''
  if (scriptMatch) {
    script = scriptMatch[1]
    const headingMatch = script.match(/^((?:import .*\n)*)\s*(\/\*[\s\S]*?\*\/)\n\s*\n/)
    if (headingMatch) {
      heading = headingMatch[2]
      script = headingMatch[1] + script.slice(headingMatch[0].length)
    }
  }

  let markup = rest
  if (kind === 'vue') {
    const templateMatch = rest.match(/^\s*<template>\n([\s\S]*)\n<\/template>\s*$/)
    if (!templateMatch) {
      throw new Error('A Vue content fragment needs its slots in a <template>')
    }
    markup = templateMatch[1].replace(/^ {2}/gm, '')
  }

  return { script, heading, units: readUnits(markup, kind) }
}

function readUnits(markup: string, kind: FragmentKind): MarkupUnit[] {
  const tag = kind === 'vue' ? 'template' : 'ng-template'
  const units: MarkupUnit[] = []
  let current: string[] | null = null
  let name = ''

  for (const line of markup.split('\n')) {
    if (current) {
      current.push(line)
      if (line === `</${tag}>`) {
        units.push(makeUnit(name, current.join('\n'), kind))
        current = null
      }
    } else if (line.trim()) {
      const match = line.match(new RegExp(`^<${tag} #(\\w+)`))
      if (!match) {
        throw new Error(`Unexpected line in a ${kind} content fragment: ${line}`)
      }
      name = match[1]
      current = [line]
      if (line.endsWith(`</${tag}>`)) {
        units.push(makeUnit(name, line, kind))
        current = null
      }
    }
  }
  if (current) {
    throw new Error(`A ${kind} content fragment's #${name} isn't closed at the first column`)
  }

  return units
}

function makeUnit(name: string, text: string, kind: FragmentKind): MarkupUnit {
  let key = name
  if (kind === 'angular') {
    if (!/^theme[A-Z]/.test(name)) {
      throw new Error(`An Angular content template's name starts with "theme": #${name}`)
    }
    key = name.charAt(5).toLowerCase() + name.slice(6) + 'Content'
  }

  for (const match of text.matchAll(/(?:\s:class|\[class\])="([^"]*)"/g)) {
    if (/[`\\]/.test(match[1])) {
      throw new Error(`A bound class's strings are single-quoted, with no escapes: ${match[0]}`)
    }
  }

  return { key, text, refs: [...readRefs(text)], isScheduler: SCHEDULER_KEY_RE.test(key) }
}

/*
The names the markup's expressions read: bound attributes, `{{ }}`s, and Angular's `@if`, `@for` and
`@switch`. Loosely: any name not after a dot, outside strings. The caller keeps only the declarations'
names.
*/
function readRefs(text: string): Set<string> {
  const expressions: string[] = []

  for (const match of text.matchAll(/\s(?::|v-|\[)[\w.-]*\]?="([^"]*)"/g)) {
    expressions.push(match[1])
  }
  for (const match of text.matchAll(/\{\{([\s\S]*?)\}\}/g)) {
    expressions.push(match[1])
  }
  for (const match of text.matchAll(/@(?:if|for|switch|case|else if)\s*\(/g)) {
    expressions.push(readParenthesized(text, match.index! + match[0].length - 1))
  }

  const refs = new Set<string>()
  for (const expression of expressions) {
    const code = expression.replace(/'[^']*'/g, '\'\'')
    for (const match of code.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)) {
      refs.add(match[0])
    }
  }
  return refs
}

function readParenthesized(text: string, open: number): string {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '(') {
      depth++
    } else if (text[i] === ')') {
      depth--
      if (!depth) {
        return text.slice(open + 1, i)
      }
    }
  }
  throw new Error(`Unbalanced parentheses in a content fragment: ${text.slice(open, open + 40)}`)
}
