/*
Reads a stock theme's source at build time, into the form the writers take (theme-source.ts): its
parts by position, and the edits of the transforms that are the same for every fork of a theme
(Tailwind, TypeScript to JavaScript). The writers make each fork from it (assemble.ts), and the build
ships the forks (fork-files.ts), so forking needs no parser.

Only scripts/generate-templates.ts and the tests import this. No entry point may, since it pulls in
@babel/parser (tests/browser.test.ts checks).
*/
import { BUTTON_ICON_KEY, type FragmentKind } from './fragment.ts'
import type { ThemeSource } from './theme-source.ts'
import { parseModule } from './ast.ts'
import { findClassStrings } from './class-strings.ts'
import { readFragment } from './fragment.ts'
import { useSingleQuotes } from './quotes.ts'
import { readSourceParts } from './read-source.ts'
import { RecordingCode } from './recording.ts'
import { stripTypes } from './strip-types.ts'
import { getTailwindEdits } from './tailwind.ts'

export interface PrepareOptions {
  jsx: boolean // whether the source has JSX in it
  // The Tailwind transform: drop the reset classes, and swap these runs of classes (Classic's sizes)
  tailwind: { dropResets: boolean, replacements: [string, string][] }
  // Vue and Angular: the theme's hand-written content markup (fragment.ts), and for Angular the
  // text of content.vue, whose script both read
  fragment?: { text: string, kind: FragmentKind, scriptText?: string }
  // Whether the framework's forks can be JavaScript, so the build works out the TypeScript strip's
  // edits. Not Angular's
  javascript: boolean
}

export function prepareThemeSource(source: string, options: PrepareOptions): ThemeSource {
  const fragment = options.fragment ? readFragment(options.fragment.text, options.fragment.kind, options.fragment.scriptText) : null
  const code = useSingleQuotes(fragment?.script ? source + '\n\n' + fragment.script : source, options.jsx)
  const ast = parseModule(code, options.jsx)
  const parts = readSourceParts(code, ast, source.length)
  const strings = findClassStrings(code, ast)

  const typeCode = new RecordingCode(code)
  if (options.javascript) {
    stripTypes(ast, typeCode)
  }

  const prepared: ThemeSource = {
    code,
    imports: parts.imports,
    decls: parts.decls,
    plugin: parts.plugin,
    classStrings: strings.map((found) => found.string),
    tailwind: getTailwindEdits(code, ast, strings, options.tailwind),
    typeEdits: typeCode.edits,
    fragment: fragment && { heading: fragment.heading, units: fragment.units },
  }

  if (fragment) {
    checkFragment(prepared)
    parts.buttonNodes.forEach((node, i) => {
      if (node.value.properties.length !== 1) {
        throw new Error(`The ${parts.plugin.buttons[i].name} button has more than an icon, which a Vue fork can't keep yet`)
      }
    })
  }

  return prepared
}

/*
The fragment has markup for each of the theme's `*Content` options and, when the theme has any, for
its button icons, and for nothing else
*/
function checkFragment(source: ThemeSource): void {
  const { optionDefaults, views } = source.plugin
  const expected = new Set<string>()
  for (const section of [optionDefaults, views]) {
    for (const prop of section ? section.props : []) {
      if (prop.isContent) {
        if (section !== optionDefaults) {
          throw new Error(`A view's ${prop.key} can't be written as a Vue or Angular fork's markup`)
        }
        expected.add(prop.key)
      }
    }
  }
  if (source.plugin.buttons.length) {
    expected.add(BUTTON_ICON_KEY)
  }

  const keys = source.fragment!.units.map((unit) => unit.key)
  const missing = [...expected].filter((key) => !keys.includes(key))
  const extra = keys.filter((key) => !expected.has(key))
  if (missing.length || extra.length) {
    throw new Error(
      `The ${source.plugin.name} content fragment doesn't match the theme's content options. ` +
      `Missing: ${missing.join(', ') || 'none'}. Not in the theme: ${extra.join(', ') || 'none'}`,
    )
  }
}
