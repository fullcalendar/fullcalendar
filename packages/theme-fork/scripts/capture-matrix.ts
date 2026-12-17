/*
Writes every fork in the test matrix, and a few more (custom prefixes, every palette and color scheme,
refusals, and MUI's), into a directory, one JSON file per case, so two versions of the generator can be compared
byte for byte: `node scripts/capture-matrix.ts <dir>`, then `diff -r`.
*/
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { type AnyForkOptions, type ColorScheme, type ForkOptions, COLOR_SCHEMES, STYLINGS, THEME_NAMES } from '../src/core/types.ts'
import type { ForkEntry } from '../src/entries/bind.ts'
import * as react from '../src/entries/react.ts'
import * as preact from '../src/entries/preact.ts'
import * as vanilla from '../src/entries/vanilla.ts'
import * as vue3 from '../src/entries/vue3.ts'
import * as angular from '../src/entries/angular.ts'
import * as webComponent from '../src/entries/web-component.ts'
import * as mui from '../src/entries/mui.ts'

const outDir = process.argv[2]
if (!outDir) {
  throw new Error('Usage: node scripts/capture-matrix.ts <dir>')
}
const entries = { react, preact, vanilla, vue3, angular, 'web-component': webComponent }
type Framework = keyof typeof entries

// replaces only a directory it wrote before, marked by MARKER
const MARKER = '.capture-matrix'
if (existsSync(outDir) && readdirSync(outDir).length) {
  if (!existsSync(`${outDir}/${MARKER}`)) {
    throw new Error(`${outDir} isn't empty, and isn't a directory this script wrote`)
  }
  rmSync(outDir, { recursive: true })
}
mkdirSync(outDir, { recursive: true })
writeFileSync(`${outDir}/${MARKER}`, '')
let count = 0

function capture(name: string, framework: Framework | 'mui', options: AnyForkOptions): void {
  let result: unknown
  try {
    const entry: ForkEntry = framework === 'mui' ? mui : entries[framework]
    result = entry.forkTheme(options)
  } catch (error) {
    const { code, message } = error as { code?: string, message: string }
    result = { error: { code, message } }
  }
  writeFileSync(`${outDir}/${framework}-${name}.json`, JSON.stringify(result, null, 2) + '\n')
  count++
}

function schemeOptions(colorScheme: ColorScheme): Partial<ForkOptions> {
  return colorScheme === 'class'
    ? { colorScheme, darkClass: 'dark' }
    : colorScheme === 'attr' ? { colorScheme, darkAttr: 'data-theme' } : { colorScheme }
}

for (const framework of Object.keys(entries) as Framework[]) {
  const { listThemes } = entries[framework]
  for (const theme of THEME_NAMES) {
    for (const styling of STYLINGS) {
      for (const scheduler of [true, false]) {
        for (const typescript of [true, false]) {
          capture(`${theme}-${styling}-${scheduler ? 'scheduler' : 'no-scheduler'}-${typescript ? 'ts' : 'js'}`, framework, {
            theme, styling, scheduler, typescript, colorScheme: 'prop', outDir: 'src/calendar-theme',
          })
        }
      }
    }
    capture(`${theme}-css-prefix`, framework, { theme, styling: 'css', colorScheme: 'prop', prefix: 'my-cal-' })
    capture(`${theme}-css-prefix-js`, framework, { theme, styling: 'css', colorScheme: 'prop', prefix: '_x', typescript: false, scheduler: false })

    const listing = listThemes().themes.find((item) => item.name === theme)!
    for (const palette of listing.palettes.length ? listing.palettes : [undefined]) {
      for (const colorScheme of COLOR_SCHEMES) {
        const base = { theme, palette, ...schemeOptions(colorScheme) } as ForkOptions
        capture(`${theme}-${palette || 'default'}-${colorScheme}-palette-only`, framework, { ...base, paletteOnly: true, outDir: '../x' })
        capture(`${theme}-${palette || 'default'}-${colorScheme}-css-modules`, framework, { ...base, styling: 'css-modules' })
      }
    }
  }
  // refusals
  capture('bad-theme', framework, { theme: 'bootstrap5' as never, styling: 'css', colorScheme: 'prop' })
  capture('bad-prefix', framework, { theme: 'classic', styling: 'css', colorScheme: 'prop', prefix: 'fc-' })
  capture('classic-palette', framework, { theme: 'classic', palette: 'blue', styling: 'css', colorScheme: 'prop' })
  capture('no-styling', framework, { theme: 'classic', colorScheme: 'prop' })
  capture('no-scheme', framework, { theme: 'classic', styling: 'css' } as ForkOptions)
}

for (const theme of THEME_NAMES) {
  for (const styling of STYLINGS) {
    for (const scheduler of [true, false]) {
      for (const typescript of [true, false]) {
        capture(`${theme}-${styling}-${scheduler ? 'scheduler' : 'no-scheduler'}-${typescript ? 'ts' : 'js'}`, 'mui', {
          theme, styling, scheduler, typescript, outDir: 'src/calendar-theme',
        })
      }
    }
  }
  capture(`${theme}-css-prefix`, 'mui', { theme, styling: 'css', prefix: 'my-cal-' })
}
capture('palette', 'mui', { theme: 'monarch', styling: 'css', palette: 'blue' } as AnyForkOptions)

console.log(`Captured ${count} cases in ${outDir}`)
