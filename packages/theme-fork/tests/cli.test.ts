/*
The fork CLI (src/cli/), in Node, against scratch projects in a temp directory: detection, exit codes,
error codes, --json, prompts and their absence, --dry-run, the overwrite guard, and the provenance
header reproducing the fork. Most cases call runCli() with fake streams; a few run the bin as a
process, as npx would.
*/
import { execFile, spawn } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { promisify } from 'node:util'
import { build } from 'esbuild'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getBinBuildOptions } from '../scripts/bin-options.ts'
import { type CliPackage, runCli } from '../src/cli/run.ts'
import type { ForkEntry } from '../src/entries/bind.ts'
import * as angular from '../src/entries/angular.ts'
import * as react from '../src/entries/react.ts'
import * as vanilla from '../src/entries/vanilla.ts'
import * as vue3 from '../src/entries/vue3.ts'
import * as webComponent from '../src/entries/web-component.ts'
import * as mui from '../src/entries/mui.ts'

const rootDir = mkdtempSync(join(tmpdir(), 'theme-fork-cli-'))
const binPath = join(import.meta.dirname, '../src/bins/react.ts')
const REACT_PKG: CliPackage = { name: '@fullcalendar/react', version: react.templates.version }

afterAll(() => {
  rmSync(rootDir, { recursive: true, force: true })
})

let projectCount = 0

/*
A scratch project: its package.json's dependencies, and its other files
*/
function makeProject(deps: Record<string, string> | null, files: Record<string, string> = {}): string {
  const dir = join(rootDir, `project-${++projectCount}`)
  mkdirSync(dir, { recursive: true })
  if (deps) {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'app', dependencies: deps }))
  }
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

interface RunResult {
  code: number
  stdout: string
  stderr: string
}

async function run(
  cwd: string,
  argv: string[],
  { entry = react, pkg = REACT_PKG, answers = null }: {
    entry?: ForkEntry
    pkg?: CliPackage | null
    answers?: string[] | null // a TTY that types these lines, or no TTY
  } = {},
): Promise<RunResult> {
  const stdin = new PassThrough() as PassThrough & { isTTY?: boolean }
  const stdout = new PassThrough()
  const stderr = new PassThrough()
  let out = ''
  let err = ''
  stdout.on('data', (chunk) => { out += chunk })
  stderr.on('data', (chunk) => { err += chunk })
  if (answers) {
    stdin.isTTY = true
    stdin.end(answers.map((line) => line + '\n').join(''))
  }
  const code = await runCli(entry, pkg, { argv, cwd, stdin, stdout, stderr })
  return { code, stdout: out, stderr: err }
}

function listFiles(dir: string): string[] {
  return existsSync(dir) ? readdirSync(dir).sort() : []
}

describe('detection', () => {
  it('forks with Tailwind for Tailwind 4, TypeScript for a tsconfig.json, and the Scheduler for a scheduler package', async () => {
    const dir = makeProject(
      { '@fullcalendar/react': '7', '@fullcalendar/react-scheduler': '7', 'tailwindcss': '^4.1.0' },
      { 'tsconfig.json': '{}' },
    )
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--json'])
    expect(result.code).toBe(0)
    const report = JSON.parse(result.stdout)
    expect(report).toMatchObject({ styling: 'tailwind', scheduler: true, typescript: true })
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.tsx', 'Scheduler.tsx', 'palette.css'])
  })

  it('uses attr by default for the Web Component and accepts --dark-attr alone', async () => {
    const args = ['theme-fork', 'classic', '--palette-only', '--out', 'styles', '--json']
    const config = { entry: webComponent, pkg: null }
    const dir = makeProject(null)
    const result = await run(dir, args, config)
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: true, colorScheme: 'attr' })
    expect(readFileSync(join(dir, 'styles/palette.css'), 'utf8')).toContain('[data-color-scheme=dark]')
    const custom = await run(dir, [...args, '--dark-attr', 'data-theme', '--force'], config)
    expect(JSON.parse(custom.stdout).instructions.steps.join(' ')).toContain('data-theme="dark"')
    expect(readFileSync(join(dir, 'styles/palette.css'), 'utf8')).toContain('[data-theme=dark]')
  })

  it('matches [data-color-scheme=dark] for the attr color scheme without --dark-attr', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'monarch', '--out', 'src/theme', '--palette-only', '--color-scheme', 'attr', '--json'])
    expect(result.code).toBe(0)
    const palette = readFileSync(join(dir, 'src/theme/palette.css'), 'utf8')
    expect(palette).toContain('[data-color-scheme=dark]')
    expect(palette).toContain('--dark-attr data-color-scheme')
  })

  it('forks with plain CSS, JavaScript and no Scheduler for a project without them', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'monarch', '--out', 'src/theme', '--json'])
    expect(JSON.parse(result.stdout)).toMatchObject({ styling: 'css', scheduler: false, typescript: false, palette: 'purple' })
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.jsx', 'palette.css', 'theme.css'])
  })

  it('takes Tailwind 4 from its packages, and the version installed over the range', async () => {
    const vite = makeProject({ '@tailwindcss/vite': '^4.0.0' })
    expect(JSON.parse((await run(vite, ['theme-fork', 'classic', '--out', 'x', '--json'])).stdout).styling).toBe('tailwind')

    const installed3 = makeProject({ tailwindcss: '^4.0.0' }, { 'node_modules/tailwindcss/package.json': '{"version":"3.4.17"}' })
    expect(JSON.parse((await run(installed3, ['theme-fork', 'classic', '--out', 'x', '--json'])).stdout).styling).toBe('css')
    const installed4 = makeProject({ tailwindcss: '^3.4.0' }, { 'node_modules/tailwindcss/package.json': '{"version":"4.1.0"}' })
    expect(JSON.parse((await run(installed4, ['theme-fork', 'classic', '--out', 'x', '--json'])).stdout).styling).toBe('tailwind')
  })

  it('reads the package.json nearest the fork\'s directory, and a tsconfig.json no higher than it', async () => {
    const dir = makeProject({ tailwindcss: '^4.0.0' }, {
      'tsconfig.json': '{}', // the monorepo's
      'apps/web/package.json': JSON.stringify({ dependencies: { '@fullcalendar/react-scheduler': '7' } }),
    })
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'apps/web/src/theme', '--json'])
    expect(JSON.parse(result.stdout)).toMatchObject({ styling: 'css', scheduler: true, typescript: false })
  })

  it('forks with plain CSS when Tailwind\'s version can\'t be told, or isn\'t 4', async () => {
    const cases: Record<string, string>[] = [
      { tailwindcss: 'latest' },
      { '@tailwindcss/postcss': '3' },
      { tailwindcss: '^3.4.0' },
      { tailwindcss: '^4.0.0 || ^3.4.0' }, // it could be 3
      { tailwindcss: '^4.0.0 || *' }, // it could be anything
      { tailwindcss: '>=4.0.0' }, // spans majors, though not 3: unknown is enough to not guess
      { tailwindcss: 'workspace:*', '@tailwindcss/postcss': '^4.0.0' },
    ]
    for (const deps of cases) {
      const dir = makeProject(deps)
      expect(JSON.parse((await run(dir, ['theme-fork', 'classic', '--out', 'x', '--json'])).stdout).styling, JSON.stringify(deps)).toBe('css')
    }
    const node = makeProject({ '@tailwindcss/node': '^4.1.0' })
    expect(JSON.parse((await run(node, ['theme-fork', 'classic', '--out', 'x', '--json'])).stdout).styling).toBe('tailwind')
  })

  it('ignores a package.json it can\'t make sense of, with a warning', async () => {
    for (const text of ['null', '[]', '{"dependencies":{"tailwindcss":4,"__proto__":"x"}}', '{ nope']) {
      const dir = makeProject(null, { 'package.json': text })
      const result = await run(dir, ['theme-fork', 'classic', '--out', 'x', '--styling', 'css', '--js', '--no-scheduler', '--json'])
      expect(result.code, text).toBe(0)
    }
    const nullDir = makeProject(null, { 'package.json': 'null' })
    const result = await run(nullDir, ['theme-fork', 'classic', '--out', 'x', '--json'])
    expect(JSON.parse(result.stdout).error.code).toBe('INPUT_MISSING')
  })

  it('takes --styling tailwind where the range allows Tailwind 4', async () => {
    for (const range of ['^4.0.0 || ^3.4.0', '^3.4.0 || latest', '>=3.0.0', '3.4.0 - 4.1.0', '>=3.0.0 <5.0.0']) {
      const dir = makeProject({ tailwindcss: range })
      expect((await run(dir, ['theme-fork', 'classic', '--out', 'x', '--styling', 'tailwind'])).code, range).toBe(0)
    }
  })

  it('refuses a Tailwind fork in a Tailwind 3 project', async () => {
    for (const range of ['3.3.0 - 3.4.19', '^3.4.0 || ~3.3.0']) {
      const only3 = makeProject({ tailwindcss: range })
      expect((await run(only3, ['theme-fork', 'classic', '--out', 'x', '--styling', 'tailwind'])).code, range).toBe(1)
    }
    const dir = makeProject({ tailwindcss: '^3.4.0' })
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'x', '--styling', 'tailwind', '--json'])
    expect(result.code).toBe(1)
    expect(JSON.parse(result.stdout).error.code).toBe('UNSUPPORTED_VARIANT')
    expect(JSON.parse(result.stdout).error.message).toMatch(/Tailwind 4.*--styling css/)
    expect(existsSync(join(dir, 'x'))).toBe(false)
  })

  it('refuses an Angular fork before Angular 17', async () => {
    const dir = makeProject({ '@angular/core': '^16.2.0' })
    const options = { entry: angular, pkg: { name: '@fullcalendar/angular', version: angular.templates.version } }
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'x', '--json'], options)
    expect(result.code).toBe(1)
    expect(JSON.parse(result.stdout).error.code).toBe('UNSUPPORTED_VARIANT')
    expect(JSON.parse(result.stdout).error.message).toMatch(/Angular 16.*Upgrade to Angular 17/)
    expect(existsSync(join(dir, 'x'))).toBe(false)

    // a palette-only fork has no templates, and Angular 17 is enough
    expect((await run(dir, ['theme-fork', 'classic', '--out', 'x', '--palette-only'], options)).code).toBe(0)
    const dir17 = makeProject({ '@angular/core': '^17.0.0' })
    expect((await run(dir17, ['theme-fork', 'classic', '--out', 'x', '--styling', 'css'], options)).code).toBe(0)
  })
})

describe('exit codes and error codes', () => {
  const cases: [string, string[], Partial<Parameters<typeof run>[2]>, number, string][] = [
    ['Bootstrap 5', ['theme-fork', 'bootstrap5', '--out', 'x'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['an unknown theme', ['theme-fork', 'nope', '--out', 'x'], {}, 1, 'INVALID_INPUT'],
    ['an unknown flag', ['theme-fork', 'classic', '--out', 'x', '--colour'], {}, 1, 'INVALID_INPUT'],
    ['a missing command', [], {}, 1, 'INPUT_MISSING'],
    ['an extra argument', ['theme-fork', 'classic', 'extra', '--out', 'x'], {}, 1, 'INVALID_INPUT'],
    ['a missing flag value', ['theme-fork', 'classic', '--out'], {}, 1, 'INVALID_INPUT'],
    ['conflicting scheduler flags', ['theme-fork', 'classic', '--out', 'x', '--scheduler', '--no-scheduler'], {}, 1, 'INVALID_INPUT'],
    ['a misspelled command', ['classic'], {}, 1, 'INVALID_INPUT'],
    ['the command as `fork`', ['fork', 'classic', '--out', 'x'], {}, 1, 'INVALID_INPUT'],
    ['a palette for Classic', ['theme-fork', 'classic', '--out', 'x', '--palette', 'red'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['an unknown palette', ['theme-fork', 'breezy', '--out', 'x', '--palette', 'mauve'], {}, 1, 'INVALID_INPUT'],
    ['a bare fc- prefix', ['theme-fork', 'classic', '--out', 'x', '--styling', 'css', '--prefix', 'fc-'], {}, 1, 'INVALID_INPUT'],
    ['a prefix without css', ['theme-fork', 'classic', '--out', 'x', '--styling', 'tailwind', '--prefix', 'x-'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['--ts and --js', ['theme-fork', 'classic', '--out', 'x', '--ts', '--js'], {}, 1, 'INVALID_INPUT'],
    ['--dark-class without class', ['theme-fork', 'classic', '--out', 'x', '--dark-class', 'night'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['an unknown color scheme', ['theme-fork', 'classic', '--out', 'x', '--color-scheme', 'auto'], {}, 1, 'INVALID_INPUT'],
    ['CSS modules in Angular', ['theme-fork', 'classic', '--out', 'x', '--styling', 'css-modules'], { entry: angular, pkg: null }, 1, 'UNSUPPORTED_VARIANT'],
    ['JavaScript in Angular', ['theme-fork', 'classic', '--out', 'x', '--js'], { entry: angular, pkg: null }, 1, 'UNSUPPORTED_VARIANT'],
    ['the Web Component prop color scheme', ['theme-fork', 'classic', '--palette-only', '--out', 'x', '--color-scheme', 'prop'], { entry: webComponent, pkg: null }, 1, 'UNSUPPORTED_VARIANT'],
    ['a full Web Component fork', ['theme-fork', 'classic', '--out', 'x'], { entry: webComponent, pkg: null }, 1, 'UNSUPPORTED_VARIANT'],
    ['no theme', ['theme-fork', '--out', 'x'], {}, 1, 'INPUT_MISSING'],
    ['an empty --out', ['theme-fork', 'classic', '--out', ''], {}, 1, 'INVALID_INPUT'],
    ['a prefix with CSS modules', ['theme-fork', 'classic', '--out', 'x', '--styling', 'css-modules', '--prefix', 'my-'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['a prefix with --palette-only', ['theme-fork', 'pulse', '--palette-only', '--out', 'x', '--prefix', 'my-'], {}, 1, 'UNSUPPORTED_VARIANT'],
    ['an unknown styling', ['theme-fork', 'classic', '--out', 'x', '--styling', 'sass'], {}, 1, 'INVALID_INPUT'],
    ['no --out', ['theme-fork', 'classic'], {}, 1, 'INPUT_MISSING'],
    ['a version the templates aren\'t from', ['theme-fork', 'classic', '--out', 'x'], { pkg: { name: '@fullcalendar/react', version: '0.0.1' } }, 1, 'VERSION_MISMATCH'],
  ]

  for (const [name, argv, options, code, errorCode] of cases) {
    it(`${name}: exits ${code} with ${errorCode}, writing nothing`, async () => {
      const dir = makeProject({ '@fullcalendar/react': '7' })
      const result = await run(dir, [...argv, '--json'], options)
      expect(result.code).toBe(code)
      const report = JSON.parse(result.stdout)
      expect(result.stderr).toBe('')
      expect(report).toMatchObject({ schemaVersion: 1, ok: false, error: { code: errorCode } })
      expect(typeof report.error.message).toBe('string')
      expect(listFiles(dir)).toEqual(['package.json'])

      // the same, for a person
      const human = await run(dir, argv, options)
      expect(human.code).toBe(code)
      expect(human.stdout).toBe('')
      expect(human.stderr).toContain(`Error (${errorCode})`)
    })
  }

  it('names the command, theme-fork, when it\'s missing or another', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    expect(JSON.parse((await run(dir, ['fork', 'classic', '--out', 'x', '--json'])).stdout).error.message)
      .toBe('Unknown command "fork". The command is theme-fork')
    expect(JSON.parse((await run(dir, ['--out', 'x', '--json'])).stdout).error.message).toBe('No command given. The command is theme-fork')
    expect((await run(dir, ['fork', 'classic'])).stderr).toContain('or theme-fork --list for the themes')
    expect(JSON.parse((await run(dir, ['--help', '--json'])).stdout).usage).toMatch(/^Usage: npx @fullcalendar\/react theme-fork <theme> \[options\]/)
  })

  it('names everything missing at once', async () => {
    const dir = makeProject({})
    expect(JSON.parse((await run(dir, ['theme-fork', '--json'])).stdout).error.message).toMatch(/^Missing <theme> and --out\./)
  })

  it('without a package.json, needs the flags it would detect, all named at once', async () => {
    const dir = makeProject(null)
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'x', '--json'])
    expect(JSON.parse(result.stdout).error).toMatchObject({
      code: 'INPUT_MISSING',
      message: expect.stringMatching(/--styling, --scheduler or --no-scheduler, --ts or --js$/),
    })
    const full = await run(dir, ['theme-fork', 'classic', '--out', 'x', '--styling', 'css', '--no-scheduler', '--js', '--json'])
    expect(full.code).toBe(0)
  })

  it('refuses to overwrite: exits 2 with OUTPUT_EXISTS, and leaves every file as it was', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'src/theme/theme.css': 'mine' })
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--json'])
    expect(result.code).toBe(2)
    expect(JSON.parse(result.stdout).error).toMatchObject({ code: 'OUTPUT_EXISTS', files: ['src/theme/theme.css'] })
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['theme.css'])
    expect(readFileSync(join(dir, 'src/theme/theme.css'), 'utf8')).toBe('mine')

    const dryRun = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--dry-run'])
    expect(dryRun.code).toBe(2)

    const forced = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--force'])
    expect(forced.code).toBe(0)
    expect(readFileSync(join(dir, 'src/theme/theme.css'), 'utf8')).toContain('.fc-classic-')
  })

  it('exits 1 with WRITE_FAILED when --out is a file, or inside one, in a dry run too', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'src/theme': 'a file' })
    for (const out of ['src/theme', 'src/theme/inner']) {
      for (const dryRun of [[], ['--dry-run']]) {
        const result = await run(dir, ['theme-fork', 'classic', '--out', out, '--json', ...dryRun])
        expect(result.code).toBe(1)
        expect(JSON.parse(result.stdout).error.code).toBe('WRITE_FAILED')
      }
    }
  })

  it('with --force, refuses to write over a directory, and changes nothing', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'src/theme/EventCalendar.jsx': 'mine', 'src/theme/theme.css/x': '' })
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--force', '--json'])
    expect(result.code).toBe(1)
    expect(JSON.parse(result.stdout).error.code).toBe('WRITE_FAILED')
    expect(readFileSync(join(dir, 'src/theme/EventCalendar.jsx'), 'utf8')).toBe('mine')
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.jsx', 'theme.css'])
  })

  it('refuses a --out that\'s a link to nothing, in a dry run too', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    symlinkSync(join(dir, 'missing'), join(dir, 'alias'))
    for (const dryRun of [[], ['--dry-run']]) {
      const result = await run(dir, ['theme-fork', 'classic', '--out', 'alias', '--json', ...dryRun])
      expect(JSON.parse(result.stdout).error.code).toBe('WRITE_FAILED')
    }
  })

  it('exits 1 with WRITE_FAILED, not a crash, for a --out it can\'t write into', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    mkdirSync(join(dir, 'locked'))
    chmodSync(join(dir, 'locked'), 0o000)
    try {
      for (const dryRun of [[], ['--dry-run']]) {
        const result = await run(dir, ['theme-fork', 'classic', '--out', 'locked', '--json', ...dryRun])
        expect(JSON.parse(result.stdout).error.code).toBe('WRITE_FAILED')
      }
    } finally {
      chmodSync(join(dir, 'locked'), 0o755)
    }
  })

  it('exits 1 with WRITE_FAILED for a --out in a directory it can read but not write, in a dry run too', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    mkdirSync(join(dir, 'read-only'))
    chmodSync(join(dir, 'read-only'), 0o555)
    try {
      for (const out of ['read-only', 'read-only/sub']) {
        for (const dryRun of [[], ['--dry-run']]) {
          const result = await run(dir, ['theme-fork', 'classic', '--out', out, '--json', ...dryRun])
          expect(result.code, `${out} ${dryRun}`).toBe(1)
          expect(JSON.parse(result.stdout).error.code).toBe('WRITE_FAILED')
        }
      }
      expect(listFiles(join(dir, 'read-only'))).toEqual([])
    } finally {
      chmodSync(join(dir, 'read-only'), 0o755)
    }
  })

  it('refuses a --out with a line break in it, U+2028 and U+2029 included', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    for (const out of ['a\nb', 'a\u2028b', 'a\u2029b']) {
      const result = await run(dir, ['theme-fork', 'classic', '--out', out, '--json'], { entry: vanilla, pkg: null })
      expect(JSON.parse(result.stdout).error.code, JSON.stringify(out)).toBe('INVALID_INPUT')
    }
  })

  it('lets only one of two forks into the same directory at the same time write', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const results = await Promise.all(['red', 'blue', 'green'].map((palette) => (
      promisify(execFile)(process.execPath, [binPath, 'theme-fork', 'monarch', '--palette', palette, '--out', 'x', '--json'], { cwd: dir })
        .then(() => 0, (error) => error.code)
    )))
    expect(results.filter((code) => code === 0).length).toBe(1)
    expect(results.filter((code) => code === 2).length).toBe(2)
    expect(listFiles(join(dir, 'x'))).toEqual(['EventCalendar.jsx', 'palette.css', 'theme.css'])
    const palettes = readFileSync(join(dir, 'x/EventCalendar.jsx'), 'utf8').match(/palette (\w+)/)![1]
    expect(readFileSync(join(dir, 'x/palette.css'), 'utf8')).toContain(`palette ${palettes}`) // all from one fork
  })

  it('counts a symbolic link as a file already there, and replaces it rather than writing through it', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'outside.css': 'keep' })
    mkdirSync(join(dir, 'src/theme'), { recursive: true })
    symlinkSync(join(dir, 'outside.css'), join(dir, 'src/theme/palette.css'))
    symlinkSync(join(dir, 'missing.css'), join(dir, 'src/theme/theme.css'))
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--json'])
    expect(result.code).toBe(2)
    expect(JSON.parse(result.stdout).error.files).toEqual(['src/theme/theme.css', 'src/theme/palette.css'])

    expect((await run(dir, ['theme-fork', 'classic', '--out', 'src/theme', '--force'])).code).toBe(0)
    expect(readFileSync(join(dir, 'outside.css'), 'utf8')).toBe('keep')
    expect(readFileSync(join(dir, 'src/theme/palette.css'), 'utf8')).toContain('Forked from')
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.jsx', 'palette.css', 'theme.css']) // no temporary files left
  })
})

describe('--json', () => {
  it('prints section 7\'s shape on stdout, and nothing on stderr', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'tsconfig.json': '{}' })
    const result = await run(dir, ['theme-fork', 'classic', '--out', 'src/calendar-theme', '--styling', 'css-modules', '--json'])
    expect(result.stderr).toBe('')
    expect(JSON.parse(result.stdout)).toEqual({
      schemaVersion: 1,
      ok: true,
      package: '@fullcalendar/react',
      version: react.templates.version,
      theme: 'classic',
      palette: null,
      paletteOnly: false,
      styling: 'css-modules',
      scheduler: false,
      typescript: true,
      colorScheme: 'prop',
      outDir: 'src/calendar-theme',
      dryRun: false,
      files: [
        'src/calendar-theme/EventCalendar.tsx',
        'src/calendar-theme/theme.module.css',
        'src/calendar-theme/palette.css',
      ],
      instructions: {
        removeImports: [
          '@fullcalendar/react/themes/classic',
          '@fullcalendar/react/themes/classic/theme.css',
          '@fullcalendar/react/themes/classic/palette.css',
        ],
        addImports: ['./src/calendar-theme/palette.css'],
        components: [{
          from: 'FullCalendar',
          to: 'EventCalendar',
          file: 'src/calendar-theme/EventCalendar.tsx',
          importKind: 'named',
        }],
        keepImports: ['@fullcalendar/react/skeleton.css'],
        steps: expect.any(Array),
      },
      warnings: [],
    })
  })

  it('prints --help as JSON too', async () => {
    const result = await run(rootDir, ['theme-fork', '--help', '--json'])
    expect(JSON.parse(result.stdout)).toMatchObject({ ok: true, usage: expect.stringContaining('Usage:') })
  })

  it('takes --json after -- as an argument, not a flag', async () => {
    const result = await run(rootDir, ['theme-fork', 'classic', '--out', 'x', '--', '--json'])
    expect(result.stdout).toBe('')
    expect(result.stderr).toContain('Unexpected arguments: --json')
  })

  it('writes an import path for a directory whose name starts with a dot', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'classic', '--out', '.theme', '--json'])
    expect(JSON.parse(result.stdout).instructions.addImports).toEqual(['./.theme/theme.css', './.theme/palette.css'])
  })

  it('ignores --scheduler and --ts flags with --palette-only, even contradictory ones', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'pulse', '--palette-only', '--out', 'x', '--scheduler', '--no-scheduler', '--ts', '--js'])
    expect(result.code).toBe(0)
  })

  it('says in --help what the framework can do', async () => {
    const help = (await run(rootDir, ['--help'], { entry: webComponent, pkg: null })).stdout
    expect(help).toMatch(/forks palettes\s+only/)
    expect(help).toContain('attr (default), class or media')
    const angularHelp = (await run(rootDir, ['--help'], { entry: angular, pkg: null })).stdout
    expect(angularHelp).toContain('--styling <method>      tailwind (Tailwind 4) or css.')
    expect(angularHelp).not.toContain('--ts, --js')
    expect((await run(rootDir, ['--help'], { entry: vanilla, pkg: null })).stdout).toContain('the scheduler\'s plugin module')
  })

  it('lists the themes', async () => {
    const result = await run(rootDir, ['theme-fork', '--list', '--json'])
    expect(result.code).toBe(0)
    const listing = JSON.parse(result.stdout)
    expect(listing).toMatchObject({ ok: true, package: '@fullcalendar/react', stylings: ['tailwind', 'css', 'css-modules'], paletteOnly: false })
    expect(listing.themes.map((theme: { name: string }) => theme.name)).toEqual(['classic', 'monarch', 'forma', 'breezy', 'pulse'])

    const webComponentListing = JSON.parse((await run(rootDir, ['theme-fork', '--list', '--json'], { entry: webComponent, pkg: null })).stdout)
    expect(webComponentListing).toMatchObject({ stylings: [], paletteOnly: true, colorSchemes: ['attr', 'class', 'media'] })

    const human = await run(rootDir, ['theme-fork', '--list'])
    expect(human.stdout).toContain('  breezy   palettes: amber, emerald, indigo (default), rose\n')
    expect(human.stdout).toContain('Bootstrap 5')
  })

  it('reports a palette-only fork, and the paths of the files from where the command ran', async () => {
    const dir = makeProject({ '@fullcalendar/vue3': '7' })
    const result = await run(dir, ['theme-fork', 'breezy', '--palette', 'rose', '--palette-only', '--out', './styles/', '--color-scheme', 'class', '--json'], {
      entry: vue3,
      pkg: { name: '@fullcalendar/vue3', version: vue3.templates.version },
    })
    expect(JSON.parse(result.stdout)).toMatchObject({
      palette: 'rose',
      paletteOnly: true,
      styling: null,
      scheduler: null,
      outDir: './styles',
      files: ['./styles/palette.css'],
      instructions: { addImports: ['./styles/palette.css'], components: [] },
    })
    expect(readFileSync(join(dir, 'styles/palette.css'), 'utf8')).toContain('.dark {')
  })
})

describe('--dry-run', () => {
  it('writes nothing, and says what it would write', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'pulse', '--out', 'src/theme', '--dry-run'])
    expect(result.code).toBe(0)
    expect(result.stdout).toContain('Would fork pulse')
    expect(result.stdout).toContain('src/theme/EventCalendar.jsx')
    expect(listFiles(dir)).toEqual(['package.json'])
  })
})

describe('prompts', () => {
  it('asks a person at a terminal for what\'s missing, with what was detected as the default', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7', 'tailwindcss': '^4.0.0' })
    // theme, directory, palette, styling (Enter: tailwind), scheduler (Enter: no), TypeScript
    const result = await run(dir, ['theme-fork'], { answers: ['breezy', 'src/theme', 'rose', '', '', 'y'] })
    expect(result.code).toBe(0)
    expect(result.stderr).toContain('Theme (classic, monarch, forma, breezy, pulse) [classic]: ')
    expect(result.stderr).toContain('Styling (tailwind, css, css-modules) [tailwind]: ')
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.tsx', 'palette.css'])
    expect(readFileSync(join(dir, 'src/theme/EventCalendar.tsx'), 'utf8'))
      .toContain('// Command: npx @fullcalendar/react theme-fork breezy --out src/theme --palette rose --styling tailwind --color-scheme prop --ts --no-scheduler\n')
  })

  it('takes what was detected with --yes, asking only for what\'s required', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', 'classic', '--yes'], { answers: ['src/theme'] })
    expect(result.code).toBe(0)
    expect(result.stderr).toBe('Directory to write the fork into [src/calendar-theme]: ')
    expect(listFiles(join(dir, 'src/theme'))).toEqual(['EventCalendar.jsx', 'palette.css', 'theme.css'])
  })

  it('refuses a palette or prefix the generator would, before asking anything', async () => {
    const dir = makeProject({})
    const palette = await run(dir, ['theme-fork', 'classic', '--palette', 'blue'], { answers: ['x'] })
    expect(palette.stderr).toMatch(/^Error \(UNSUPPORTED_VARIANT\): The classic theme has one palette/)
    const prefix = await run(dir, ['theme-fork', 'classic', '--prefix', 'fc-'], { answers: ['x'] })
    expect(prefix.stderr).toMatch(/^Error \(INVALID_INPUT\): .*bare "fc-"/)
  })

  it('refuses a prefix, dark-mode name or --out the generator would, before asking for the theme', async () => {
    const dir = makeProject({})
    const cases = [
      ['--prefix', 'fc-'],
      ['--color-scheme', 'class', '--dark-class', '-bad'],
      ['--color-scheme', 'attr', '--dark-attr', 'a b'],
      ['--out', 'a\nb'],
    ]
    for (const flags of cases) {
      const result = await run(dir, ['theme-fork', ...flags], { answers: ['classic', 'x'] })
      expect(result.code, flags.join(' ')).toBe(1)
      expect(result.stderr, flags.join(' ')).toMatch(/^Error \(INVALID_INPUT\)/)
    }
  })

  it('refuses what the flags alone refuse before asking anything', async () => {
    const dir = makeProject({})
    const webComponentResult = await run(dir, ['theme-fork'], { entry: webComponent, pkg: null, answers: ['classic', 'x'] })
    expect(webComponentResult.code).toBe(1)
    expect(webComponentResult.stderr).toMatch(/^Error \(UNSUPPORTED_VARIANT\): .*palettes only/)
    const angularResult = await run(dir, ['theme-fork', 'classic', '--js'], { entry: angular, pkg: null, answers: ['x'] })
    expect(angularResult.stderr).toMatch(/^Error \(UNSUPPORTED_VARIANT\): .*TypeScript/)
  })

  it('never opens the terminal when it has nothing to ask', async () => {
    const dir = makeProject({})
    const stdin = new PassThrough() as PassThrough & { isTTY?: boolean }
    stdin.isTTY = true // never ended: reading it would hang
    const code = await runCli(react, REACT_PKG, {
      argv: ['theme-fork', 'classic', '--out', 'x', '--yes'], cwd: dir, stdin, stdout: new PassThrough(), stderr: new PassThrough(),
    })
    expect(code).toBe(0)
    expect(stdin.listenerCount('data')).toBe(0)
  })

  it('never asks with --json, even at a terminal', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork', '--json'], { answers: ['classic'] })
    expect(result.code).toBe(1)
    expect(JSON.parse(result.stdout).error.code).toBe('INPUT_MISSING')
    expect(result.stderr).toBe('')
  })

  it('stops when the input ends before an answer', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const result = await run(dir, ['theme-fork'], { answers: [] })
    expect(result.code).toBe(1)
    expect(result.stderr).toContain('Cancelled')
  })
})

describe('the bin, as a process', () => {
  const execFileAsync = promisify(execFile)

  it('never waits for input without a TTY, even when stdin stays open', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const child = spawn(process.execPath, [binPath, 'theme-fork', '--out', 'x'], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] })
    let stderr = ''
    child.stderr.on('data', (chunk) => { stderr += chunk })
    const code = await new Promise((resolve) => child.on('close', resolve)) // stdin is never ended
    expect(code).toBe(1)
    expect(stderr).toContain('INPUT_MISSING')
  })

  it('exits 2 for files already there, and prints JSON on stdout alone', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' }, { 'x/palette.css': 'mine' })
    const error = await execFileAsync(process.execPath, [binPath, 'theme-fork', 'classic', '--out', 'x', '--json'], { cwd: dir })
      .catch((e) => e)
    expect(error.code).toBe(2)
    expect(JSON.parse(error.stdout).error.code).toBe('OUTPUT_EXISTS')
    expect(error.stderr).toBe('')
  })

  it('writes the same fork again from the command in its header', async () => {
    const flags = ['--styling', 'css', '--prefix', 'my-', '--palette', 'emerald', '--color-scheme', 'attr', '--dark-attr', 'data-mode']
    const first = makeProject({ '@fullcalendar/react': '7', '@fullcalendar/react-scheduler': '7' }, { 'tsconfig.json': '{}' })
    await execFileAsync(process.execPath, [binPath, 'theme-fork', 'breezy', '--out', 'src/theme', ...flags], { cwd: first })
    const header = readFileSync(join(first, 'src/theme/EventCalendar.tsx'), 'utf8').match(/^\/\/ Command: npx @fullcalendar\/react (.*)$/m)![1]

    const second = makeProject(null) // nothing to detect from: the command says it all
    await execFileAsync(process.execPath, [binPath, ...header.split(' ')], { cwd: second })
    const names = listFiles(join(first, 'src/theme'))
    expect(names).toEqual(['EventCalendar.tsx', 'Scheduler.tsx', 'palette.css', 'theme.css'])
    expect(listFiles(join(second, 'src/theme'))).toEqual(names)
    for (const name of names) {
      expect(readFileSync(join(second, 'src/theme', name), 'utf8'), name).toBe(readFileSync(join(first, 'src/theme', name), 'utf8'))
    }
  })

  it('reproduces a fork into a directory starting with a dash', async () => {
    const first = makeProject({ '@fullcalendar/react': '7' })
    expect((await run(first, ['theme-fork', 'classic', '--out=-theme'])).code).toBe(0)
    const header = readFileSync(join(first, '-theme/EventCalendar.jsx'), 'utf8').match(/^\/\/ Command: npx @fullcalendar\/react (.*)$/m)![1]
    expect(header).toContain('--out=-theme ')
    const second = makeProject(null)
    expect((await run(second, header.split(' '))).code).toBe(0)
    expect(readFileSync(join(second, '-theme/EventCalendar.jsx'), 'utf8')).toBe(readFileSync(join(first, '-theme/EventCalendar.jsx'), 'utf8'))
  })

  it('reproduces a vanilla fork from its header too (in process)', async () => {
    const first = makeProject({ fullcalendar: '7' })
    const result = await run(first, ['theme-fork', 'monarch', '--out', 'lib/theme', '--styling', 'tailwind'], {
      entry: vanilla,
      pkg: { name: 'fullcalendar', version: vanilla.templates.version },
    })
    expect(result.code).toBe(0)
    const header = readFileSync(join(first, 'lib/theme/event-calendar.js'), 'utf8').match(/^\/\/ Command: npx fullcalendar (.*)$/m)![1]
    const second = makeProject(null)
    expect((await run(second, header.split(' '), { entry: vanilla, pkg: null })).code).toBe(0)
    expect(listFiles(join(second, 'lib/theme'))).toEqual(listFiles(join(first, 'lib/theme')))
    for (const name of listFiles(join(first, 'lib/theme'))) {
      expect(readFileSync(join(second, 'lib/theme', name), 'utf8'), name).toBe(readFileSync(join(first, 'lib/theme', name), 'utf8'))
    }
  })
})

describe('the bundled bin', () => {
  // as the build makes it, and as a framework package ships it: bin/fork.js beside its package.json, whose
  // `type` is module, so Node loads the bin as ESM
  const pkgDir = join(rootDir, 'node_modules/@fullcalendar/react')
  const forkBin = join(pkgDir, 'bin/fork.js')

  let imports: string[] = []

  beforeAll(async () => {
    const result = await build(getBinBuildOptions(join(import.meta.dirname, '../'), ['react'], join(pkgDir, 'bin')))
    imports = Object.values(result.metafile.outputs).flatMap((output) => output.imports.map((item) => item.path))
    renameSync(join(pkgDir, 'bin/react.js'), forkBin)
    chmodSync(forkBin, 0o755)
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@fullcalendar/react', type: 'module', version: react.templates.version }))
  }, 30000)

  it('runs as an executable, and takes its package and version from its package.json', async () => {
    const dir = makeProject({ '@fullcalendar/react': '7' })
    const { stdout } = await promisify(execFile)(forkBin, ['theme-fork', 'monarch', '--out', 'theme', '--json'], { cwd: dir })
    expect(JSON.parse(stdout)).toMatchObject({ ok: true, package: '@fullcalendar/react', version: react.templates.version })
    expect(listFiles(join(dir, 'theme'))).toEqual(['EventCalendar.jsx', 'palette.css', 'theme.css'])
  })

  it('refuses to run from a package of another version', async () => {
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@fullcalendar/react', type: 'module', version: '0.0.1' }))
    const error = await promisify(execFile)(forkBin, ['theme-fork', 'classic', '--out', 'x', '--json'], { cwd: makeProject({}) }).catch((e) => e)
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@fullcalendar/react', type: 'module', version: react.templates.version }))
    expect(error.code).toBe(1)
    expect(JSON.parse(error.stdout).error.code).toBe('VERSION_MISMATCH')
  })

  it('imports nothing but Node\'s own modules', () => {
    expect(readFileSync(forkBin, 'utf8').startsWith('#!/usr/bin/env node\n')).toBe(true)
    expect(imports.length).toBeGreaterThan(0)
    expect(imports.filter((source) => !source.startsWith('node:'))).toEqual([])
  })
})

describe('MUI', () => {
  const MUI_PKG: CliPackage = { name: '@fullcalendar/mui', version: mui.templates.version }
  const runMui = (cwd: string, argv: string[]) => run(cwd, argv, { entry: mui, pkg: MUI_PKG })

  it('forks a theme\'s components, asking for no palette or color scheme', async () => {
    const dir = makeProject({ '@fullcalendar/mui': '7', '@fullcalendar/react-scheduler': '7' }, { 'tsconfig.json': '{}' })
    const { code, stdout } = await runMui(dir, ['theme-fork', 'pulse', '--out', 'src/calendar-theme', '--styling', 'css', '--json'])
    expect(code).toBe(0)
    const report = JSON.parse(stdout)
    expect(report).toMatchObject({ ok: true, package: '@fullcalendar/mui', palette: null, colorScheme: null, scheduler: true, typescript: true })
    expect(listFiles(join(dir, 'src/calendar-theme'))).toEqual([
      'EventCalendar.tsx',
      'EventCalendarFrame.tsx',
      'EventCalendarToolbar.tsx',
      'EventCalendarViews.tsx',
      'Scheduler.tsx',
      'SchedulerViews.tsx',
      'icons.tsx',
      'theme.css',
    ])
    expect(report.instructions.components.map((item: { from: string, to: string, file: string, importKind: string }) => [item.from, item.to, item.file, item.importKind])).toEqual([
      ['EventCalendar', 'EventCalendar', 'src/calendar-theme/EventCalendar.tsx', 'default'],
      ['ResourceTimeline', 'Scheduler', 'src/calendar-theme/Scheduler.tsx', 'default'],
      ['ResourceTimeGrid', 'Scheduler', 'src/calendar-theme/Scheduler.tsx', 'default'],
    ])
    // the header's command makes the same files again
    const header = readFileSync(join(dir, 'src/calendar-theme/EventCalendar.tsx'), 'utf8').split('\n')[1]
    expect(header).toBe('// Command: npx @fullcalendar/mui theme-fork pulse --out src/calendar-theme --styling css --ts --scheduler')
  })

  it.each([
    ['--palette', 'red'],
    ['--palette-only'],
    ['--color-scheme', 'media'],
  ])('refuses %s', async (...flag) => {
    const { code, stdout } = await runMui(makeProject({}), ['theme-fork', 'monarch', '--out', 'x', '--styling', 'css', '--ts', '--scheduler', ...flag, '--json'])
    expect(code).toBe(1)
    expect(JSON.parse(stdout).error).toMatchObject({ code: 'UNSUPPORTED_VARIANT', message: expect.stringContaining(`${flag[0]} don't apply`) })
  })

  it('lists its themes and stylings, without palettes or color schemes', async () => {
    const { stdout } = await runMui(makeProject({}), ['theme-fork', '--list'])
    expect(stdout).toContain('@fullcalendar/mui@')
    expect(stdout).toContain('Stylings: tailwind, css, css-modules')
    expect(stdout).not.toMatch(/palettes:|one palette|Color schemes:/)
    const json = JSON.parse((await runMui(makeProject({}), ['theme-fork', '--list', '--json'])).stdout)
    expect(json.colorSchemes).toEqual([])
    expect(json.themes.map((theme: { palettes: string[] }) => theme.palettes)).toEqual([[], [], [], [], []])
  })

  it('leaves the palette and color-scheme options out of its help', async () => {
    const { stdout } = await runMui(makeProject({}), ['theme-fork', '--help'])
    expect(stdout).toContain('Usage: npx @fullcalendar/mui theme-fork <theme> [options]')
    expect(stdout).not.toMatch(/--palette|--color-scheme|--dark-/)
  })

  it('runs as the bundled bin', async () => {
    const pkgDir = join(rootDir, 'node_modules/@fullcalendar/mui')
    const forkBin = join(pkgDir, 'bin/fork.js')
    await build(getBinBuildOptions(join(import.meta.dirname, '../'), ['mui'], join(pkgDir, 'bin')))
    renameSync(join(pkgDir, 'bin/mui.js'), forkBin)
    chmodSync(forkBin, 0o755)
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@fullcalendar/mui', type: 'module', version: mui.templates.version }))
    const dir = makeProject({ '@fullcalendar/mui': '7', tailwindcss: '4' })
    const { stdout } = await promisify(execFile)(forkBin, ['theme-fork', 'breezy', '--out', 'theme', '--no-scheduler', '--json'], { cwd: dir })
    expect(JSON.parse(stdout)).toMatchObject({ ok: true, package: '@fullcalendar/mui', styling: 'tailwind', typescript: false })
    expect(listFiles(join(dir, 'theme'))).toEqual(['EventCalendar.jsx', 'EventCalendarFrame.jsx', 'EventCalendarToolbar.jsx', 'EventCalendarViews.jsx', 'icons.jsx'])
  }, 30000)
})
