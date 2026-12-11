/*
Builds the package:

- dist/: an ES module per entry point, with nothing left to import (the generator has no dependencies:
  the theme sources were parsed by generate-templates.ts), the type declarations, and the package.json,
  README and license, since it's published from dist/ as the other packages are
- bin/<framework>.js: each framework's fork CLI, one self-contained Node script, which the framework
  package's own build copies in as its `bin` (FORK-CLI.md, section 6, "What ships where"). Not
  published with this package

The workspace's `standard-scripts pkg:build` isn't used: its theming plugin rewrites the class names in
any file under a `themes/<name>/` path, and this package has nothing for its other steps to do.

The framework packages' builds copy the bins (scripts/copy-bin.ts), so this builds before them.
*/
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { type Metafile, build } from 'esbuild'
import { getBinBuildOptions } from './bin-options.ts'

const pkgDir = fileURLToPath(new URL('..', import.meta.url))

const ENTRIES = ['index', 'react', 'preact', 'vanilla', 'vue3', 'angular', 'web-component', 'mui']
const BINS = ['react', 'preact', 'vanilla', 'vue3', 'angular', 'web-component', 'mui']

execFileSync(process.execPath, [pkgDir + 'scripts/generate-templates.ts'], { stdio: 'inherit' })
rmSync(pkgDir + 'dist', { recursive: true, force: true })
rmSync(pkgDir + 'bin', { recursive: true, force: true })

const result = await build({
  entryPoints: ENTRIES.map((entry) => ({ in: `${pkgDir}src/entries/${entry}.ts`, out: entry })),
  outdir: pkgDir + 'dist',
  bundle: true,
  splitting: true, // the generator is shared by every entry
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  chunkNames: 'chunks/[name]-[hash]',
  logLevel: 'warning',
  metafile: true,
  absWorkingDir: pkgDir, // so the metafile's paths are the package's, wherever the build runs from
})
checkImports(result.metafile, () => false)

const binResult = await build(getBinBuildOptions(pkgDir, BINS, pkgDir + 'bin'))
checkImports(binResult.metafile, (path) => path.startsWith('node:'))
for (const name of BINS) {
  chmodSync(`${pkgDir}bin/${name}.js`, 0o755)
}

execFileSync(pkgDir + 'node_modules/.bin/tsc', [
  '-p', pkgDir + 'tsconfig.json',
  '--noEmit', 'false',
  '--emitDeclarationOnly',
  '--declaration',
  '--outDir', pkgDir + 'dist/types',
], { stdio: 'inherit' })

writeDistPackageJson()
copyFileSync(pkgDir + 'README.md', pkgDir + 'dist/README.md')
copyFileSync(pkgDir + '../../LICENSE.md', pkgDir + 'dist/LICENSE.md')

/*
The published package.json, as standard-scripts writes the other packages' (standard/scripts/src/pkg/
json.ts): the monorepo's shared fields, this one's own, its paths relative to dist/, and nothing for
development
*/
function writeDistPackageJson(): void {
  const pkg = JSON.parse(readFileSync(pkgDir + 'package.json', 'utf8'))
  const base = JSON.parse(readFileSync(pkgDir + '../../package.json', 'utf8'))
  const toDist = (path: string) => path.replace(/^\.\/dist\//, './')
  const exports: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(pkg.exports as Record<string, string | Record<string, string>>)) {
    exports[key] = typeof value === 'string'
      ? toDist(value)
      : Object.fromEntries(Object.entries(value).map(([condition, path]) => [condition, toDist(path)]))
  }

  const distPkg = {
    ...pkg, // its key order
    ...base,
    ...pkg,
    keywords: [...(base.keywords || []), ...(pkg.keywords || [])],
    repository: { ...base.repository, directory: 'packages/theme-fork' },
    exports,
  }
  for (const key of ['private', 'scripts', 'devDependencies', 'publishConfig', 'engines', 'files']) {
    delete distPkg[key]
  }
  writeFileSync(pkgDir + 'dist/package.json', JSON.stringify(distPkg, null, 2) + '\n')
}

/*
Nothing for an installed copy to resolve but Node's own modules (for the CLI), no dependency bundled
in (the generator has none: a parser here would be the build's), and none of the build's own code
(src/prepare/)
*/
function checkImports(metafile: Metafile, isAllowed: (path: string) => boolean): void {
  for (const [file, output] of Object.entries(metafile.outputs)) {
    const bare = output.imports.filter((item) => (
      !item.path.startsWith('.') && !item.path.startsWith('dist/') && !isAllowed(item.path)
    ))
    const prepare = Object.keys(output.inputs).filter((input) => (
      input.includes('src/prepare/') || input.includes('node_modules/')
    ))
    if (bare.length || prepare.length) {
      throw new Error(`${file} imports ${[...bare.map((item) => item.path), ...prepare].join(', ')}`)
    }
  }
}
