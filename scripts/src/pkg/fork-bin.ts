import { join as joinPaths } from 'path'
import { pathToFileURL } from 'url'
import { type MonorepoStruct } from '../utils/monorepo-struct.ts'

/*
A framework package's fork CLI (`npx @fullcalendar/react theme-fork <theme>`). @fullcalendar/theme-fork
builds each framework's CLI as one self-contained script, `bin/<framework>.js`, and the framework
package's build copies its own in, at the path its package.json's `bin` names, so the CLI runs offline
at the installed version and the package has no dependency on theme-fork. `buildConfig.forkBin` names
the framework.

theme-fork's scripts/copy-bin.ts copies the bin in. theme-fork must be built first: turbo.json orders
it so, and CI, the release workflow and check-release.sh build it on its own before a recursive
`pnpm run build`, which would order it after these packages, since its tests devDepend on them. In
`pnpm dev`, a bin that isn't built yet is skipped, with a warning.

Angular's package doesn't build with these scripts, and copies its own (angular/scripts/postprocess-dist.ts).
*/
export const THEME_FORK_PKG_NAME = '@fullcalendar/theme-fork'

export async function writeForkBin(
  pkgDir: string,
  pkgJson: any,
  monorepoStruct: MonorepoStruct,
  isDev = false,
): Promise<void> {
  const framework: string | undefined = pkgJson.buildConfig?.forkBin
  if (!framework) {
    return
  }

  const binPaths = typeof pkgJson.bin === 'string' ? [pkgJson.bin] : Object.values(pkgJson.bin || {})
  if (binPaths.length !== 1) {
    throw new Error(`${pkgJson.name}: buildConfig.forkBin needs one entry in "bin"`)
  }

  const themeForkDir = monorepoStruct.pkgNameToDir[THEME_FORK_PKG_NAME]
  if (!themeForkDir) {
    throw new Error(`${pkgJson.name}: no ${THEME_FORK_PKG_NAME} in the workspace, to build its fork CLI from`)
  }
  const { copyForkBin } = await import(pathToFileURL(joinPaths(themeForkDir, 'scripts/copy-bin.ts')).href)
  if (!copyForkBin(framework, joinPaths(pkgDir, 'dist', binPaths[0] as string), isDev)) {
    console.warn(`${pkgJson.name}: no fork CLI until ${THEME_FORK_PKG_NAME} is built`)
  }
}
