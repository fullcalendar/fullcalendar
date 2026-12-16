import { join as joinPaths } from 'path'
import { copyFile, rm, writeFile } from 'fs/promises'
import { globby } from 'globby'
import { writeDistPkgJson } from './json.ts'
import { analyzePkg, type PkgAnalysis } from '../utils/pkg-analysis.ts'
import { type ScriptContext } from '../utils/script-runner.ts'
import { writeBundles } from './bundle.ts'
import { copySkills } from './skills.ts'
import { writeForkBin } from './fork-bin.ts'
import { compileTs } from '../utils/monorepo-ts.ts'
import { type MonorepoStruct } from '../utils/monorepo-struct.ts'

const tscArtifacts = [
  '.tsout',
  'tsconfig.tsbuildinfo',
]

const pathsToDelete = [
  './dist/*',
  // leave tscArtifacts
  ...tscArtifacts.map((artifact) => `!./dist/${artifact}`),
]

export default async function(this: ScriptContext, ...args: string[]) {
  const { monorepoStruct } = this
  const pkgDir = this.cwd
  const isDev = args.includes('--dev')

  await buildPkg(pkgDir, monorepoStruct, isDev)
}

export async function buildPkg(pkgDir: string, monorepoStruct: MonorepoStruct, isDev: boolean) {
  const pkgJson = monorepoStruct.pkgDirToJson[pkgDir]
  const pkgAnalysis = analyzePkg(pkgDir)

  await deleteBuiltFiles(pkgDir)
  await writeDistPkgJson(pkgDir, pkgJson, isDev)
  copySkills(pkgJson.name, joinPaths(pkgDir, 'dist'))

  // tsc needs tsconfig.json and package.json from above
  await compileTs(pkgDir)

  await Promise.all([
    writeBundles(pkgDir, pkgJson, isDev),
    writeDistNpmIgnore(pkgDir),
    writeDistReadme(pkgDir), // needs dist folder
    writeDistLicense(pkgAnalysis), // needs dist folder
    writeForkBin(pkgDir, pkgJson, monorepoStruct),
  ])
}

export async function writeDistNpmIgnore(pkgDir: string): Promise<void> {
  await writeFile(
    joinPaths(pkgDir, 'dist', '.npmignore'),
    tscArtifacts.join('\n') + '\n',
  )
}

export async function writeDistReadme(pkgDir: string): Promise<void> {
  await copyFile(
    joinPaths(pkgDir, 'README.md'),
    joinPaths(pkgDir, 'dist', 'README.md'),
  )
}

export async function writeDistLicense(pkgAnalysis: PkgAnalysis): Promise<void> {
  await copyFile(
    pkgAnalysis.isPublicMui
      ? joinPaths(pkgAnalysis.pkgDir, 'LICENSE.md')
      : joinPaths(pkgAnalysis.metaRootDir, 'LICENSE.md'),
    joinPaths(pkgAnalysis.pkgDir, 'dist', 'LICENSE.md'),
  )
}

export async function deleteBuiltFiles(pkgDir: string): Promise<void> {
  const relPaths = await globby(pathsToDelete, { cwd: pkgDir, onlyFiles: false })

  await Promise.all(
    relPaths.map(async (relPath) => {
      await rm(
        joinPaths(pkgDir, relPath),
        { force: true, recursive: true },
      )
    }),
  )
}
