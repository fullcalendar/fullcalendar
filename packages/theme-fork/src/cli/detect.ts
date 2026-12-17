import { readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

/*
What the CLI reads from the app's project, to fill in what the command doesn't say (FORK-CLI.md,
section 2, "What the CLI reads"): the nearest package.json above the fork's directory, and a
tsconfig.json between the two. Read-only.
*/
export interface ProjectInfo {
  packageJsonPath: string | null // null when no package.json is found: nothing can be detected
  // null without Tailwind. Otherwise the majors its version could be: the one installed, or every one
  // the package.json's ranges allow (`^4.0.0 || ^3.4.0`: 3 and 4). null when they can't be told
  tailwind: { majors: number[] | null } | null
  scheduler: boolean // a FullCalendar scheduler package is a dependency
  typescript: boolean // a tsconfig.json between the fork's directory and the package.json
  angularMajor: number | null
  warnings: string[]
}

const SCHEDULER_PACKAGE_RE = /^(@fullcalendar\/[\w-]+-scheduler|fullcalendar-scheduler)$/
// Tailwind's own integrations, versioned with it
const TAILWIND_PACKAGE_RE = /^@tailwindcss\/(vite|postcss|cli|node|webpack)$/

export function detectProject(outDir: string): ProjectInfo {
  const info: ProjectInfo = {
    packageJsonPath: null,
    tailwind: null,
    scheduler: false,
    typescript: false,
    angularMajor: null,
    warnings: [],
  }

  const packageJsonPath = findUp(outDir, 'package.json')
  if (!packageJsonPath) {
    return info
  }
  let pkg: unknown
  try {
    pkg = JSON.parse(readFileSync(packageJsonPath, 'utf8'))
  } catch {
    pkg = null
  }
  if (!isObject(pkg)) {
    info.warnings.push(`Couldn't read ${packageJsonPath}, so nothing was detected from it`)
    return info
  }
  info.packageJsonPath = packageJsonPath
  const projectDir = dirname(packageJsonPath)

  const deps: Record<string, string> = Object.create(null) // a dependency named __proto__ is just a name
  for (const field of ['peerDependencies', 'devDependencies', 'dependencies']) { // the last wins
    const value = pkg[field]
    if (isObject(value)) {
      for (const [name, range] of Object.entries(value)) {
        if (typeof range === 'string') {
          deps[name] = range
        }
      }
    }
  }

  info.scheduler = Object.keys(deps).some((name) => SCHEDULER_PACKAGE_RE.test(name))

  // the version installed, or else the one asked for, of Tailwind or of an integration of it
  const tailwindPackages = Object.keys(deps).filter((name) => name === 'tailwindcss' || TAILWIND_PACKAGE_RE.test(name))
  if (tailwindPackages.length) {
    const installed = readInstalledVersion(projectDir, 'tailwindcss')
    const majors = installed ? [readMajor(installed)] : tailwindPackages.flatMap((name) => readMajors(deps[name]))
    // a range it can't read could be any version, so then none is known
    const known = majors.includes(null) ? [] : majors as number[]
    info.tailwind = { majors: known.length ? [...new Set(known)].sort((a, b) => a - b) : null }
  }

  if (deps['@angular/core'] !== undefined) {
    const installed = readInstalledVersion(projectDir, '@angular/core')
    info.angularMajor = readMajor(installed || deps['@angular/core'])
  }

  info.typescript = Boolean(findUp(outDir, 'tsconfig.json', projectDir))
  return info
}

/*
The nearest file of that name in the directory or above it, up to `stopDir` when given. The directory
needn't exist yet.
*/
function findUp(fromDir: string, fileName: string, stopDir?: string): string | null {
  let dir = fromDir
  for (;;) {
    const path = join(dir, fileName)
    if (isFile(path)) {
      return path
    }
    const parent = dirname(dir)
    if (dir === stopDir || parent === dir) {
      return null
    }
    dir = parent
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function readInstalledVersion(projectDir: string, name: string): string | null {
  const path = findUp(projectDir, join('node_modules', name, 'package.json'))
  if (path) {
    try {
      const version = JSON.parse(readFileSync(path, 'utf8')).version
      return typeof version === 'string' ? version : null
    } catch {
      // fall back to the range in package.json
    }
  }
  return null
}

/*
The major version of a version, or of a range within one major: '4.1.3', '^4.0.0', '~3.4', '4.x'. null
for one it can't tell, or that spans majors: 'latest', 'workspace:*', '*', '>=3.0.0', '3.4.0 - 4.1.0'.
'3.3.0 - 3.4.19' is 3
*/
export function readMajor(range: string): number | null {
  const hyphen = range.match(/^\s*(\S+)\s+-\s+(\S+)\s*$/) // '3.3.0 - 3.4.19': one major when both ends are
  if (hyphen) {
    const [from, to] = [readMajor(hyphen[1]), readMajor(hyphen[2])]
    return from !== null && from === to ? from : null
  }
  const match = range.match(/^\s*(?:[\^~]|=)?\s*v?(\d+)(?:\.(?:\d+|[xX*])){0,2}(?:-[\w.-]+)?(?:\+[\w.-]+)?\s*$/)
  return match ? Number(match[1]) : null
}

/*
The majors a range allows, one per alternative: '^4.0.0 || ^3.4.0' is [4, 3]
*/
export function readMajors(range: string): (number | null)[] {
  return range.split('||').map((alternative) => readMajor(alternative))
}
