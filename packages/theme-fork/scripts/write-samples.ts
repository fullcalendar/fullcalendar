/*
Writes sample forks for reading by eye into .planning/theme-fork/samples/ (or the directory given),
one folder per combination, with the wiring instructions as instructions.json.

  pnpm samples [dir]
*/
import { fileURLToPath } from 'node:url'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { AnyForkOptions } from '../src/core/types.ts'
import * as react from '../src/entries/react.ts'
import * as preact from '../src/entries/preact.ts'
import * as vanilla from '../src/entries/vanilla.ts'
import * as vue3 from '../src/entries/vue3.ts'
import * as angular from '../src/entries/angular.ts'
import * as webComponent from '../src/entries/web-component.ts'
import * as mui from '../src/entries/mui.ts'

const outDir = process.argv[2] || fileURLToPath(new URL('../../../../.planning/theme-fork/samples/', import.meta.url))
const entries = { react, preact, vanilla, vue3, angular, 'web-component': webComponent, mui }

const SAMPLES: [string, keyof typeof entries, AnyForkOptions][] = [
  ['react-classic-css', 'react', { theme: 'classic', styling: 'css', colorScheme: 'prop' }],
  ['react-classic-tailwind', 'react', { theme: 'classic', styling: 'tailwind', colorScheme: 'class', darkClass: 'dark' }],
  ['react-classic-css-modules', 'react', { theme: 'classic', styling: 'css-modules', colorScheme: 'prop' }],
  ['react-classic-css-js-no-scheduler', 'react', { theme: 'classic', styling: 'css', colorScheme: 'prop', typescript: false, scheduler: false }],
  ['react-monarch-css', 'react', { theme: 'monarch', styling: 'css', colorScheme: 'media' }],
  ['react-monarch-css-modules', 'react', { theme: 'monarch', styling: 'css-modules', colorScheme: 'media' }],
  ['react-monarch-tailwind', 'react', { theme: 'monarch', styling: 'tailwind', colorScheme: 'media' }],
  ['react-breezy-tailwind-js', 'react', { theme: 'breezy', palette: 'rose', styling: 'tailwind', colorScheme: 'attr', darkAttr: 'data-theme', typescript: false }],
  ['preact-pulse-css', 'preact', { theme: 'pulse', styling: 'css', colorScheme: 'prop' }],
  ['preact-forma-tailwind-no-scheduler', 'preact', { theme: 'forma', styling: 'tailwind', colorScheme: 'prop', scheduler: false }],
  ['vanilla-classic-css', 'vanilla', { theme: 'classic', styling: 'css', colorScheme: 'prop' }],
  ['vanilla-monarch-css-modules-js', 'vanilla', { theme: 'monarch', styling: 'css-modules', colorScheme: 'prop', typescript: false }],
  ['vanilla-breezy-tailwind', 'vanilla', { theme: 'breezy', styling: 'tailwind', colorScheme: 'class', darkClass: 'dark' }],
  ['react-pulse-palette-only', 'react', { theme: 'pulse', palette: 'blue', paletteOnly: true, colorScheme: 'class', darkClass: 'dark' }],
  ['vue3-classic-css', 'vue3', { theme: 'classic', styling: 'css', colorScheme: 'prop' }],
  ['vue3-classic-tailwind', 'vue3', { theme: 'classic', styling: 'tailwind', colorScheme: 'class', darkClass: 'dark' }],
  ['vue3-classic-css-modules', 'vue3', { theme: 'classic', styling: 'css-modules', colorScheme: 'prop' }],
  ['vue3-classic-css-js-no-scheduler', 'vue3', { theme: 'classic', styling: 'css', colorScheme: 'prop', typescript: false, scheduler: false }],
  ['vue3-monarch-css', 'vue3', { theme: 'monarch', styling: 'css', colorScheme: 'media' }],
  ['vue3-monarch-css-modules', 'vue3', { theme: 'monarch', styling: 'css-modules', colorScheme: 'media' }],
  ['vue3-breezy-tailwind-js', 'vue3', { theme: 'breezy', palette: 'rose', styling: 'tailwind', colorScheme: 'attr', darkAttr: 'data-theme', typescript: false }],
  ['vue3-pulse-css', 'vue3', { theme: 'pulse', styling: 'css', colorScheme: 'prop' }],
  ['vue3-forma-tailwind-no-scheduler', 'vue3', { theme: 'forma', styling: 'tailwind', colorScheme: 'prop', scheduler: false }],
  ['angular-classic-css', 'angular', { theme: 'classic', styling: 'css', colorScheme: 'prop' }],
  ['angular-classic-tailwind', 'angular', { theme: 'classic', styling: 'tailwind', colorScheme: 'class', darkClass: 'dark' }],
  ['angular-monarch-css', 'angular', { theme: 'monarch', styling: 'css', colorScheme: 'media' }],
  ['angular-breezy-tailwind', 'angular', { theme: 'breezy', palette: 'rose', styling: 'tailwind', colorScheme: 'attr', darkAttr: 'data-theme' }],
  ['angular-pulse-css', 'angular', { theme: 'pulse', styling: 'css', colorScheme: 'prop' }],
  ['angular-forma-tailwind-no-scheduler', 'angular', { theme: 'forma', styling: 'tailwind', colorScheme: 'prop', scheduler: false }],
  ['web-component-breezy-palette-only', 'web-component', { theme: 'breezy', palette: 'emerald', paletteOnly: true, colorScheme: 'class', darkClass: 'dark' }],
  ['mui-monarch-css', 'mui', { theme: 'monarch', styling: 'css' }],
  ['mui-classic-css-modules-js', 'mui', { theme: 'classic', styling: 'css-modules', typescript: false }],
  ['mui-forma-tailwind-no-scheduler', 'mui', { theme: 'forma', styling: 'tailwind', scheduler: false }],
]

rmSync(outDir, { recursive: true, force: true })

for (const [name, framework, options] of SAMPLES) {
  const dir = `${outDir}/${name}/`
  mkdirSync(dir, { recursive: true })
  const result = entries[framework].forkTheme({ outDir: 'src/calendar-theme', ...options } as never)
  for (const [fileName, text] of Object.entries(result.files)) {
    writeFileSync(dir + fileName, text)
  }
  writeFileSync(dir + 'instructions.json', JSON.stringify({ command: result.command, ...result.instructions, warnings: result.warnings }, null, 2) + '\n')
}

console.log(`Wrote ${SAMPLES.length} samples to ${outDir}`)
