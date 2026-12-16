/*
Hash the actual files the full browser matrix renders. A release bump changes the provenance
comments, but doesn't change how a fork renders. Leave calendar runtime changes to the smoke tests.
*/
import { createHash } from 'node:crypto'
import { findPackageJSON } from 'node:module'
import { existsSync, globSync, readFileSync } from 'node:fs'
import { getMuiCases, getPaletteCases, getRenderCases } from '../tests-render/matrix.ts'
import { muiFiles, paletteFiles, renderFiles } from '../tests-render/write-forks.ts'

function digest(files: Record<string, string>): string {
  const hash = createHash('sha256')
  for (const name of Object.keys(files).sort()) {
    hash.update(JSON.stringify([name, files[name].replaceAll('\r\n', '\n')]))
  }
  return hash.digest('hex')
}

function sources(patterns: string[]): string {
  const files: Record<string, string> = {}
  for (const pattern of patterns) {
    const paths = globSync(pattern)
    if (!paths.length) {
      throw new Error(`No render inputs matched ${pattern}`)
    }
    for (const path of paths) {
      files[path.replaceAll('\\', '/')] = readFileSync(path, 'utf8')
    }
  }
  return digest(files)
}

function forks(): string {
  const files: Record<string, string> = {}
  function add(id: string, output: Record<string, string>) {
    for (const [name, source] of Object.entries(output)) {
      files[`${id}/${name}`] = source.replace(/(Forked from \S+@)\S+ /, '$1VERSION ')
    }
  }
  for (const item of getRenderCases('full')) {
    add(item.id, renderFiles(item))
  }
  for (const item of getMuiCases('full')) {
    add(item.id, muiFiles(item))
  }
  for (const item of getPaletteCases('full')) {
    add(item.id, paletteFiles(item))
  }
  return digest(files)
}

// Resolve each tool from the package that uses it, including transitive dependencies.
function dependencies(): Record<string, string> {
  const versions: Record<string, string> = {}
  function add(from: string | URL, names: string[]) {
    for (const name of names) {
      const path = findPackageJSON(name, from)
      if (!path) {
        throw new Error(`Cannot find ${name} from ${from}`)
      }
      versions[name] = JSON.parse(readFileSync(path, 'utf8')).version
    }
  }
  add(import.meta.url, [
    'react', 'react-dom', 'preact', 'preact10', 'vue', '@vue/compiler-sfc', '@vitejs/plugin-vue',
    '@angular/core', '@angular/compiler', '@angular/compiler-cli', '@angular/common', '@angular/platform-browser',
    'tailwindcss', '@tailwindcss/node', '@tailwindcss/oxide', 'typescript', 'esbuild',
    'vitest', '@vitest/browser-playwright', 'playwright',
  ])
  add(new URL('../../../../theming/ui-mui/package.json', import.meta.url), ['@mui/material', '@mui/icons-material'])
  add(new URL('../../../scripts/package.json', import.meta.url), ['postcss', 'postcss-selector-parser'])
  add(import.meta.resolve('@tailwindcss/node'), ['lightningcss'])
  add(import.meta.resolve('vitest'), ['vite'])
  return versions
}

const { scripts } = JSON.parse(readFileSync('package.json', 'utf8'))
const result = {
  forks: forks(),
  stock: sources([
    '../preact/src/themes/*/**/*.{tsx,ts,css,vue,html}', '../../../theming/ui-mui/src/*/*.{tsx,css}',
    '../../scripts/src/pkg/utils/class-name.ts', '../../scripts/src/pkg/utils/rollup-plugins-theming.ts',
    '../../scripts/src/pkg/utils/hash-generator.ts',
  ]),
  skeleton: sources(['../preact/src/styles.module.css']),
  tests: digest({
    files: sources([
      'tests-render/*.{ts,tsx}', 'vitest.render.config.ts', 'src/prepare/classic-sizes.ts',
      'scripts/verify-render.sh', 'scripts/check-render-report.ts',
    ]),
    full: scripts['test:render:full'],
    preact10: scripts['test:render:preact10'],
  }),
  dependencies: dependencies(),
}

function checkRecord(file: string): string[] {
  if (!existsSync(file)) {
    return [`Missing ${file}`]
  }
  let saved
  try {
    saved = JSON.parse(readFileSync(file, 'utf8'))
  } catch {
    return [`Cannot read ${file} as JSON`]
  }

  const changes: string[] = []
  for (const key of ['forks', 'stock', 'skeleton', 'tests'] as const) {
    if (saved?.[key] !== result[key]) {
      changes.push(key)
    }
  }
  const previous = saved?.dependencies
  if (!previous || typeof previous !== 'object') {
    changes.push('dependencies')
  } else {
    const names = new Set([...Object.keys(previous), ...Object.keys(result.dependencies)])
    for (const name of names) {
      if (previous[name] !== result.dependencies[name]) {
        changes.push(`dependencies: ${name} (${previous[name] ?? 'missing'} → ${result.dependencies[name] ?? 'removed'})`)
      }
    }
  }
  return changes
}

if (process.argv[2] === '--print') {
  console.log(JSON.stringify(result, null, 2))
} else if (process.argv[2] === '--check') {
  const changes = checkRecord('render-verification.json')
  if (changes.length) {
    console.error('Theme render verification is out of date:')
    for (const change of changes) {
      console.error('  - ' + change)
    }
    console.error('Run pnpm --filter @fullcalendar/theme-fork run test:render:verify')
    console.error('and commit the updated render-verification.json with your changes.')
    process.exitCode = 1
  } else {
    console.log('Theme render verification is current.')
  }
} else {
  throw new Error('Expected --check or --print')
}
