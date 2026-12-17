#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { copySkills } from '../../../scripts/src/pkg/skills.ts'
import { copyForkBin } from '../../theme-fork/scripts/copy-bin.ts'

const STANDARD_ROOT = path.resolve(import.meta.dirname, '../../..')
const VANILLA_PKG = path.join(STANDARD_ROOT, 'packages/vanilla/package.json')
const VANILLA_DIST = path.join(STANDARD_ROOT, 'packages/vanilla/dist')
const ANGULAR_DIST = path.join(STANDARD_ROOT, 'packages/angular/dist/lib')

interface BuildExportConfig {
  format: 'module' | 'css' | 'global'
  [key: string]: unknown
}

// Read vanilla's buildConfig.exports
const vanillaPkg = JSON.parse(fs.readFileSync(VANILLA_PKG, 'utf-8'))
const buildExports: Record<string, BuildExportConfig> = vanillaPkg.buildConfig.exports

// ng-packagr emits extensionless relative paths, including imports it generates for NgModules.
// NodeNext requires explicit extensions in this ESM package.
for (const file of fs.globSync('**/*.d.ts', { cwd: ANGULAR_DIST })) {
  const dest = path.join(ANGULAR_DIST, file)
  const source = fs.readFileSync(dest, 'utf8')
  const updated = source.replace(/\b(from\s+|import\()(['"])(\.\.?\/[^'"]+)\2/g, (match, prefix, quote, id) => {
    if (/\.(?:[cm]?js|json)$/.test(id)) {
      return match
    }
    const target = path.resolve(path.dirname(dest), id)
    if (fs.existsSync(target + '.d.ts')) {
      return prefix + quote + id + '.js' + quote
    }
    if (fs.existsSync(path.join(target, 'index.d.ts'))) {
      return prefix + quote + id + '/index.js' + quote
    }
    throw new Error(`Cannot resolve ${id} in ${file}`)
  })
  if (updated !== source) {
    fs.writeFileSync(dest, updated)
  }
}

// 1. Vanilla publishes each locale at locales/<code>/index.js.
const localeModules = fs.globSync('locales/*/index.js', { cwd: VANILLA_DIST })
  .map(file => `./locales/${path.basename(path.dirname(file))}`)

if (!localeModules.length) {
  throw new Error('No Vanilla locale modules found. Build fullcalendar before @fullcalendar/angular.')
}

// 2. Get the theme modules from buildConfig.exports.
const themeModules = Object.entries(buildExports)
  .filter(([key, val]) => key.startsWith('./themes/') && val.format === 'module')
  .map(([key]) => key)

// 3. Re-export each locale and theme with its matching declaration.
for (const exportKey of [...localeModules, ...themeModules]) {
  const modulePath = exportKey.slice(2)
  const content = `export { default } from "fullcalendar/${modulePath}"\n`
  fs.mkdirSync(path.dirname(path.join(ANGULAR_DIST, modulePath)), { recursive: true })
  fs.writeFileSync(path.join(ANGULAR_DIST, `${modulePath}.mjs`), content)
  fs.writeFileSync(path.join(ANGULAR_DIST, `${modulePath}.d.ts`), content)
}

console.log(`Generated ${localeModules.length} locale and ${themeModules.length} theme re-exports`)

// 4. Generate plugin/utility module re-exports (driven by buildConfig.exports)
const pluginUtilityModules = Object.entries(buildExports)
  .filter(([key, val]) =>
    val.format === 'module' &&
    [
      './daygrid',
      './timegrid',
      './list',
      './multimonth',
      './interaction',
      './locales-all',
      './protected-api',
      './protected-styles'
    ].includes(key)
  )
  .map(([key]) => key)

for (const exportKey of pluginUtilityModules) {
  const modulePath = exportKey.slice(2) // 'daygrid', 'interaction', etc.

  // Special case: protected-api has no default export
  const content = modulePath === 'protected-api'
    ? `export * from "fullcalendar/${modulePath}"\n`
    : `export * from "fullcalendar/${modulePath}"\nexport { default } from "fullcalendar/${modulePath}"\n`

  fs.writeFileSync(path.join(ANGULAR_DIST, `${modulePath}.mjs`), content)
  fs.writeFileSync(path.join(ANGULAR_DIST, `${modulePath}.d.ts`), content)
}

console.log(`Generated ${pluginUtilityModules.length} plugin/utility module re-exports`)

// 5. Copy CSS files (driven by buildConfig.exports)
const cssExports = Object.entries(buildExports)
  .filter(([key, val]) => val.format === 'css')
  .map(([key]) => key)

for (const exportKey of cssExports) {
  const cssPath = exportKey.slice(2) // 'skeleton.css' or 'themes/classic/theme.css'
  const src = path.join(VANILLA_DIST, cssPath)
  const dest = path.join(ANGULAR_DIST, cssPath)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(src, dest)
}

console.log(`Copied ${cssExports.length} CSS files`)

// 6. Update package.json with new exports
const angularPkg = JSON.parse(fs.readFileSync(path.join(ANGULAR_DIST, 'package.json'), 'utf-8'))

// Add locale wildcard
angularPkg.exports['./locales/*'] = {
  types: './locales/*.d.ts',
  default: './locales/*.mjs'
}

// Add theme module exports
for (const exportKey of themeModules) {
  const themePath = exportKey.slice(2)
  angularPkg.exports[exportKey] = {
    types: `./${themePath}.d.ts`,
    default: `./${themePath}.mjs`
  }
}

// Add CSS exports
for (const exportKey of cssExports) {
  angularPkg.exports[exportKey] = exportKey // './foo.css' -> './foo.css'
}

// Add plugin/utility module exports
for (const exportKey of pluginUtilityModules) {
  const modulePath = exportKey.slice(2)
  angularPkg.exports[exportKey] = {
    types: `./${modulePath}.d.ts`,
    default: `./${modulePath}.mjs`
  }
}

fs.writeFileSync(
  path.join(ANGULAR_DIST, 'package.json'),
  JSON.stringify(angularPkg, null, 2) + '\n'
)

console.log('Updated package.json exports')
console.log(`Total exports: ${Object.keys(angularPkg.exports).length}`)

// 7. The fork CLI (`npx @fullcalendar/angular theme-fork <theme>`): @fullcalendar/theme-fork builds it as one
// self-contained script, which must be built first, and it's copied in at the path the package.json's
// `bin` names (standard-scripts does the same for the other framework
// packages: standard/scripts/src/pkg/fork-bin.ts)
const binPaths = Object.values(angularPkg.bin || {}).filter((value) => typeof value === 'string') as string[]
if (binPaths.length !== 1) {
  throw new Error('Expected one "bin" in lib/package.json, for the fork CLI')
}
copyForkBin('angular', path.join(ANGULAR_DIST, binPaths[0]))
console.log(`Copied the fork CLI to ${binPaths[0]}`)

copySkills(angularPkg.name, ANGULAR_DIST)
console.log('Done!')
