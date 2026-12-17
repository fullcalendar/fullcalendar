import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import ts from 'typescript'
import * as react from '../src/entries/react.ts'
import * as preact from '../src/entries/preact.ts'
import * as vanilla from '../src/entries/vanilla.ts'
import * as vue3 from '../src/entries/vue3.ts'
import * as angular from '../src/entries/angular.ts'
import { type ForkOptions, type ForkResult, type Styling, type ThemeName, STYLINGS, THEME_NAMES } from '../src/core/types.ts'

export const ENTRIES = { react, preact, vanilla, vue3, angular }

export type FrameworkName = keyof typeof ENTRIES

export const FRAMEWORKS = Object.keys(ENTRIES) as FrameworkName[]

export interface Combo {
  framework: FrameworkName
  theme: ThemeName
  styling: Styling
  scheduler: boolean
  typescript: boolean
}

export function getCombos(filter: Partial<Combo> = {}): Combo[] {
  const combos: Combo[] = []
  for (const framework of FRAMEWORKS) {
    for (const theme of THEME_NAMES) {
      for (const styling of STYLINGS) {
        for (const scheduler of [true, false]) {
          for (const typescript of [true, false]) {
            const combo = { framework, theme, styling, scheduler, typescript }
            if (framework === 'angular' && (styling === 'css-modules' || !typescript)) {
              continue // Angular forks are TypeScript, without CSS modules
            }
            if (Object.entries(filter).every(([key, value]) => combo[key as keyof Combo] === value)) {
              combos.push(combo)
            }
          }
        }
      }
    }
  }
  return combos
}

export function comboName(combo: Combo): string {
  return [
    combo.framework,
    combo.theme,
    combo.styling,
    combo.scheduler ? 'scheduler' : 'no-scheduler',
    combo.typescript ? 'ts' : 'js',
  ].join('-')
}

export function fork(combo: Combo, extra: Partial<ForkOptions> = {}): ForkResult {
  return ENTRIES[combo.framework].forkTheme({
    theme: combo.theme,
    styling: combo.styling,
    scheduler: combo.scheduler,
    typescript: combo.typescript,
    colorScheme: 'prop',
    ...extra,
  })
}

/*
A generated file's code and markup: a module's code is all code, a Vue component's is its scripts, and
an Angular template's is all markup
*/
export function splitFile(name: string, text: string): { scripts: { code: string, typescript: boolean, jsx: boolean }[], markup: string } {
  if (name.endsWith('.vue')) {
    const scripts = [...text.matchAll(/<script( setup)?( lang="ts")?>\n([\s\S]*?)<\/script>/g)]
      .map((match) => ({ code: match[3], typescript: Boolean(match[2]), jsx: false }))
    const template = text.match(/\n<template>\n[\s\S]*\n<\/template>\n/)
    return { scripts, markup: template ? template[0] : '' }
  }
  if (name.endsWith('.html')) {
    return { scripts: [], markup: text }
  }
  return { scripts: [{ code: text, typescript: /\.tsx?$/.test(name), jsx: /x$/.test(name) }], markup: '' }
}

/*
The words of a markup's static `class` attributes, and of the strings in its bound ones,
:class="[iconClass, name === 'prev' ? 'rotate-90' : '-rotate-90']" or [class]="…"
*/
export function getMarkupClassWords(markup: string): string[] {
  return [
    ...[...markup.matchAll(/\sclass="([^"]*)"/g)].map((match) => match[1]),
    ...[...markup.matchAll(/(?:\s:class|\[class\])="([^"]*)"/g)].flatMap((match) => (
      [...match[1].matchAll(/'([^']*)'/g)].map((string) => string[1])
    )),
  ].flatMap((text) => text.split(' ')).filter(Boolean)
}

/*
Type-checking forks in a small app that renders them (typecheck.test.ts, mui.test.ts, vue.test.ts):
writing its files, and the compiler options. TypeScript forks are checked strictly. JavaScript ones
only for names they use but don't import or declare, imports that don't exist, and imports they don't
use: their options aren't typed, so the rest would be noise
*/
export const CSS_MODULES_DECLARATION = 'declare module \'*.module.css\' {\n  const styles: Record<string, string>\n  export default styles\n}\n'

export const JS_DIAGNOSTICS = [
  2304, // Cannot find name
  2305, // Module has no exported member
  2307, // Cannot find module
  2552, // Cannot find name. Did you mean
  2724, // has no exported member named. Did you mean
  6133, // declared but its value is never read
  6192, // All imports in import declaration are unused
]

export function getStrictnessOptions(typescript: boolean): ts.CompilerOptions {
  return typescript
    ? {
        strict: true,
        noUnusedLocals: true,
        noUnusedParameters: true,
        verbatimModuleSyntax: true,
        noUncheckedIndexedAccess: true, // a CSS module's lookups are `string | undefined`
      }
    : { allowJs: true, checkJs: true, strict: false, noUnusedLocals: true }
}

/*
Writes files into `dir`, keeping their paths
*/
export function createAppWriter(dir: string): { write: (path: string, text: string) => void, files: string[] } {
  const files: string[] = []
  return {
    files,
    write(path, text) {
      const fullPath = join(dir, path)
      mkdirSync(dirname(fullPath), { recursive: true })
      writeFileSync(fullPath, text)
      files.push(fullPath)
    },
  }
}

/*
The problems tsc finds in `files`, each with its path from `rootDir`
*/
export function typeCheck(files: string[], typescript: boolean, rootDir: string, options: ts.CompilerOptions): string[] {
  const program = ts.createProgram(files, {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    types: [],
    jsx: ts.JsxEmit.ReactJSX, // as Vite's React template takes it
    skipLibCheck: true,
    noEmit: true,
    ...getStrictnessOptions(typescript),
    ...options,
  })
  return ts.getPreEmitDiagnostics(program).filter((diagnostic) => (
    typescript || JS_DIAGNOSTICS.includes(diagnostic.code)
  )).map((diagnostic) => {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
    if (!diagnostic.file) {
      return message
    }
    const { line } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start!)
    return `${diagnostic.file.fileName.slice(rootDir.length + 1)}:${line + 1}: ${message}`
  })
}
