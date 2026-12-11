import type { BuildOptions } from 'esbuild'

/*
How the build bundles each framework's fork CLI into one self-contained Node script (build.ts), shared
with the test that runs the bundle (tests/cli.test.ts)
*/
export function getBinBuildOptions(pkgDir: string, frameworks: string[], outdir: string): BuildOptions & { metafile: true } {
  return {
    entryPoints: frameworks.map((name) => ({ in: `${pkgDir}src/bins/${name}.ts`, out: name })),
    outdir,
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node18', // the oldest the CLI runs on: util.parseArgs is from 18.3
    banner: { js: '#!/usr/bin/env node' },
    logLevel: 'warning',
    metafile: true,
    absWorkingDir: pkgDir,
  }
}
