import { readFileSync } from 'node:fs'
import type { ForkEntry } from '../entries/bind.ts'
import { type CliPackage, runCli } from './run.ts'

/*
Runs the fork CLI as a framework package's `bin`. The package's name and version, for the provenance
header and `--json`, come from its own package.json, next to the bin's directory.
*/
export async function main(entry: ForkEntry, packageJsonUrl: URL): Promise<void> {
  process.exitCode = await runCli(entry, readPackage(packageJsonUrl), {
    argv: process.argv.slice(2),
    cwd: process.cwd(),
    stdin: process.stdin,
    stdout: process.stdout,
    stderr: process.stderr,
  })
}

function readPackage(url: URL): CliPackage | null {
  try {
    const { name, version } = JSON.parse(readFileSync(url, 'utf8'))
    return typeof name === 'string' && typeof version === 'string' ? { name, version } : null
  } catch {
    return null // run from outside a package, as in this package's own tests
  }
}
