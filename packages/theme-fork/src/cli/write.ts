import { randomBytes } from 'node:crypto'
import { type Stats, accessSync, closeSync, constants, copyFileSync, linkSync, lstatSync, mkdirSync, openSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { CliError } from './errors.ts'
import { joinDisplayPath } from './paths.ts'

/*
Whether the fork's directory is one, or can be made: neither it nor the nearest of its parents that
exists is anything but a directory
*/
export function checkOutDir(outPath: string, outDir: string): void {
  let path = outPath
  for (;;) {
    let stats: Stats | null = null
    try {
      stats = statSync(path) // through a symbolic link, which may point at a directory
    } catch (error) {
      notThereOrThrow(error, path)
    }
    if (!stats && lstatOrNull(path)) {
      throw new CliError('WRITE_FAILED', `${path === outPath ? outDir : path} is a link to nothing`)
    }
    if (stats) {
      if (!stats.isDirectory()) {
        throw new CliError('WRITE_FAILED', path === outPath ? `${outDir} isn't a directory` : `${outDir} is inside ${path}, which isn't a directory`)
      }
      try {
        accessSync(path, constants.W_OK) // where the files, or the directories for them, would be made
      } catch {
        throw new CliError('WRITE_FAILED', `${path === outPath ? outDir : path} can't be written into`)
      }
      return
    }
    const parent = dirname(path)
    if (parent === path) {
      return
    }
    path = parent
  }
}

/*
An entry's stats, or null when nothing is there. Anything else that stops it being read (no
permission, a loop of links) means it can't be written either
*/
export function lstatOrNull(path: string): Stats | null {
  try {
    return lstatSync(path)
  } catch (error) {
    return notThereOrThrow(error, path)
  }
}

function notThereOrThrow(error: unknown, path: string): null {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'ENOENT' || code === 'ENOTDIR') {
    return null
  }
  throw new CliError('WRITE_FAILED', `Can't write to ${path}: ${(error as Error).message}`)
}

/*
Every file goes to a new temporary name first. Then, with --force, the files already there are moved
aside, and the new ones renamed in; without it, each new one is linked in under its name, which fails
if something got there since the check (another fork running at the same time), rather than replace
it. Anything that fails puts back what was there, so a failed write leaves the directory as it found
it, apart from creating it. Nothing is written through a symbolic link: a temporary file is created
only where nothing is, and a rename replaces a link rather than follow it.
*/
export function writeFiles(outPath: string, outDir: string, files: Record<string, string>, force: boolean): void {
  const id = `${process.pid}-${randomBytes(4).toString('hex')}`
  const names = Object.keys(files)
  const temporary: string[] = [] // new files, not yet in place
  const movedAside: [string, string][] = [] // [backup, path] of files that were there
  const placed: string[] = []
  let current = '' // the file being placed
  try {
    mkdirSync(outPath, { recursive: true })
    for (const name of names) {
      const temporaryPath = join(outPath, `.${name}.${id}.tmp`)
      const fd = openSync(temporaryPath, 'wx') // fails if anything is at the name
      temporary.push(temporaryPath) // before it's written, so a write that fails halfway is removed too
      try {
        writeFileSync(fd, files[name])
      } finally {
        closeSync(fd)
      }
    }
    if (force) {
      for (const name of names) {
        const path = join(outPath, name)
        if (lstatOrNull(path)) {
          const backup = join(outPath, `.${name}.${id}.old`)
          renameSync(path, backup)
          movedAside.push([backup, path])
        }
      }
    }
    names.forEach((name, i) => {
      const path = join(outPath, name)
      current = name
      if (force) {
        renameSync(temporary[i], path)
      } else {
        placeWithoutReplacing(temporary[i], path)
      }
      placed.push(path)
    })
  } catch (error) {
    // put back what was there. Each step on its own, so one that fails doesn't stop the others
    for (const path of placed) {
      tryTo(() => rmSync(path, { force: true }))
    }
    const notRestored = movedAside.filter(([backup, path]) => !tryTo(() => renameSync(backup, path)))
    for (const path of temporary) {
      tryTo(() => rmSync(path, { force: true }))
    }
    const restoreNote = notRestored.length
      ? `. These files couldn't be put back, and are still under the names they were moved to: ${notRestored.map(([backup, path]) => `${path} at ${backup}`).join(', ')}`
      : ''
    if ((error as NodeJS.ErrnoException).code === 'EEXIST' && !force && placed.length < names.length && current) {
      throw new CliError(
        'OUTPUT_EXISTS',
        `Files appeared in ${outDir} while the fork was being written, so nothing was written${restoreNote}`,
        [joinDisplayPath(outDir, current)],
      )
    }
    throw new CliError('WRITE_FAILED', `Couldn't write the fork: ${(error as Error).message}${restoreNote}`)
  }
  // the fork is in place: what's left is tidying
  for (const path of temporary) {
    tryTo(() => rmSync(path, { force: true })) // the links' other names
  }
  for (const [backup] of movedAside) {
    tryTo(() => rmSync(backup, { force: true }))
  }
}

// whether it worked
function tryTo(run: () => void): boolean {
  try {
    run()
    return true
  } catch {
    return false // left behind, as a hidden temporary file
  }
}

/*
Puts a file at a name where nothing is, failing with EEXIST if something is. A hard link does it
atomically; where the file system has none, a copy that creates the file exclusively does
*/
function placeWithoutReplacing(from: string, to: string): void {
  try {
    linkSync(from, to)
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code !== 'EPERM' && code !== 'ENOTSUP' && code !== 'EOPNOTSUPP' && code !== 'ENOSYS') {
      throw error
    }
    try {
      copyFileSync(from, to, constants.COPYFILE_EXCL)
    } catch (copyError) {
      if ((copyError as NodeJS.ErrnoException).code !== 'EEXIST') {
        rmSync(to, { force: true }) // a copy that made the file and then failed
      }
      throw copyError
    }
  }
}
