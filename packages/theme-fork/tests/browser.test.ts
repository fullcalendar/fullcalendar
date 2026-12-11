/*
The generator runs in a browser (the demos page), so each entry point must bundle for one without
anything Node-only. It also ships in seven CLIs, so it carries no parser, nor any other dependency: the
build parses the theme sources (src/prepare/), and forking is string operations
*/
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'

const ENTRIES = ['index', 'react', 'preact', 'vanilla', 'vue3', 'angular', 'web-component', 'mui']

describe('the entry points bundle for a browser', () => {
  for (const entry of ENTRIES) {
    it(entry, async () => {
      const result = await build({
        entryPoints: [fileURLToPath(new URL(`../src/entries/${entry}.ts`, import.meta.url))],
        bundle: true,
        write: false,
        format: 'esm',
        platform: 'browser',
        minify: true,
        logLevel: 'silent',
        metafile: true,
      })
      expect(result.errors).toEqual([])
      const inputs = Object.keys(result.metafile.inputs)
      // what's in the bundle: the inputs tree-shaking left something of
      const output = Object.values(result.metafile.outputs)[0]
      const bundled = Object.entries(output.inputs).filter(([, input]) => input.bytesInOutput).map(([path]) => path)
      expect(inputs.filter((input) => /^node:|^(fs|path|process|os|url)$/.test(input))).toEqual([])

      expect(inputs.filter((input) => input.includes('node_modules/')), 'a dependency, like a parser').toEqual([])
      expect(inputs.filter((input) => input.includes('src/prepare/')), 'the build\'s own code').toEqual([])

      // a parser bundled inside some other module wouldn't show in the paths: the code besides the
      // templates is the generator alone, well under any parser's size
      const codeBytes = Object.entries(output.inputs)
        .filter(([input]) => !input.includes('src/templates/'))
        .reduce((sum, [, input]) => sum + input.bytesInOutput, 0)
      expect(codeBytes, 'the generator\'s size, minified').toBeLessThan(64 * 1024)

      const code = result.outputFiles[0].text
      console.log(`${entry}: ${Math.round(code.length / 1024)} KB, ${Math.round(gzipSync(code).length / 1024)} KB gzipped`)

      // no framework's entry carries another framework's forks
      const forkFiles = inputs.filter((input) => /-files\.generated|mui-themes\.generated/.test(input))
      expect(forkFiles.map((input) => input.replace(/^.*\//, '')), 'forks').toEqual(getExpectedForks(entry))
      expect(getContents(bundled)).toEqual(getExpectedContents(entry))
    })
  }

  // as the build splits them (scripts/build.ts): an entry point and the shared chunks it imports
  it('each carries only its own generator and stylesheets, with the chunks it shares', async () => {
    const result = await build({
      entryPoints: ENTRIES.map((entry) => ({ in: fileURLToPath(new URL(`../src/entries/${entry}.ts`, import.meta.url)), out: entry })),
      bundle: true,
      splitting: true,
      write: false,
      outdir: 'out',
      format: 'esm',
      platform: 'neutral',
      chunkNames: 'chunks/[name]-[hash]',
      logLevel: 'silent',
      metafile: true,
    })
    const outputs = result.metafile.outputs
    for (const entry of ENTRIES) {
      const bundled = new Set<string>()
      const seen = new Set<string>()
      const visit = (file: string) => {
        if (seen.has(file)) {
          return
        }
        seen.add(file)
        for (const [input, { bytesInOutput }] of Object.entries(outputs[file].inputs)) {
          if (bytesInOutput) {
            bundled.add(input)
          }
        }
        for (const imported of outputs[file].imports) {
          if (imported.kind === 'import-statement' && outputs[imported.path]) {
            visit(imported.path)
          }
        }
      }
      visit(`out/${entry}.js`)
      expect(getContents([...bundled]), entry).toEqual(getExpectedContents(entry))
    }
  })

  it('with no dependencies to install', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    expect(pkg.dependencies || {}).toEqual({})
  })
})

/*
Which generator and stylesheets an entry point carries: only its own
*/
function getExpectedContents(entry: string): Record<string, boolean> {
  return {
    'the generator': entry !== 'web-component',
    'the stock themes\' stylesheets': !['mui', 'web-component', 'index'].includes(entry),
    'the stock palettes': !['mui', 'index'].includes(entry),
  }
}

function getContents(inputs: string[]): Record<string, boolean> {
  return {
    'the generator': inputs.some((input) => input.endsWith('core/generate.ts')),
    'the stock themes\' stylesheets': inputs.some((input) => input.includes('stylesheets.generated')),
    'the stock palettes': inputs.some((input) => input.includes('palettes.generated')),
  }
}

/*
The framework's own forks, and no other's
*/
function getExpectedForks(entry: string): string[] {
  if (entry === 'mui') {
    return ['mui-themes.generated.ts']
  }
  return ['index', 'web-component'].includes(entry) ? [] : [`${entry}-files.generated.ts`]
}
