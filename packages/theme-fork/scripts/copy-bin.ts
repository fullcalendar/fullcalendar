/*
Gives a framework package's build this package's fork CLI for that framework, `bin/<framework>.js`.
The framework packages' builds call it to copy the bin in (standard/scripts/src/pkg/fork-bin.ts, and
Angular's scripts/postprocess-dist.ts).

This package must be built first. Turbo does that (turbo.json). A recursive `pnpm run build` would
order it after the framework packages, since its tests devDepend on them, so CI, the release workflow
and scripts/bin/check-release.sh build it on its own first, and leave it out of the recursive build.
A bin that's missing is an error, except in `pnpm dev`, which doesn't need the CLI. One that's stale,
after an edit here without a rebuild, is copied as it is.
*/
import { chmodSync, copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const pkgDir = fileURLToPath(new URL('..', import.meta.url))

/*
Copies the fork CLI for `framework` to `destPath`, executable. Returns whether it was there to copy:
when it isn't, it throws, unless `optional`
*/
export function copyForkBin(framework: string, destPath: string, optional = false): boolean {
  const binPath = join(pkgDir, 'bin', framework + '.js')
  if (!existsSync(binPath)) {
    if (optional) {
      return false
    }
    throw new Error(`No ${binPath}: build @fullcalendar/theme-fork first (pnpm --filter @fullcalendar/theme-fork run build)`)
  }
  mkdirSync(dirname(destPath), { recursive: true })
  copyFileSync(binPath, destPath)
  chmodSync(destPath, 0o755)
  return true
}
