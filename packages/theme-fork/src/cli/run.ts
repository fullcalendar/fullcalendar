import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import type { ForkEntry } from '../entries/bind.ts'
import { SUBCOMMAND, normalizeOptions } from '../core/options.ts'
import {
  type AnyForkOptions,
  type ColorScheme,
  type ForkOptions,
  type ForkResult,
  type Styling,
  type ThemeName,
  COLOR_SCHEMES,
  THEME_NAMES,
} from '../core/types.ts'
import { type ProjectInfo, detectProject } from './detect.ts'
import { CliError, toCliError } from './errors.ts'
import { SCHEMA_VERSION, formatListing, formatReport, getUsage } from './output.ts'
import { joinDisplayPath, toDisplayPath, toImportPath } from './paths.ts'
import { type Prompter, PromptCancelled, createPrompter } from './prompt.ts'
import { checkOutDir, lstatOrNull, writeFiles } from './write.ts'

/*
The fork CLI, `npx @fullcalendar/<framework> theme-fork <theme> [options]` (FORK-CLI.md, sections 1
to 4 and 7): it reads the command and the app's project, asks a person at a terminal for what it
can't tell, generates the fork with the framework's entry point, and writes it into `--out`. Each
framework package's `bin` binds its own entry point (main.ts).

It writes nothing until every file is generated and checked, touches nothing outside `--out`, and
makes no network requests.
*/
export interface CliIo {
  argv: string[] // after the command's name, ex: ['theme-fork', 'classic', '--out', 'src/theme']
  cwd: string
  stdin: NodeJS.ReadableStream & { isTTY?: boolean }
  stdout: NodeJS.WritableStream
  stderr: NodeJS.WritableStream
}

// The framework package the CLI runs from, as its package.json says
export interface CliPackage {
  name: string
  version: string
}

export const EXIT_OK = 0
export const EXIT_ERROR = 1
export const EXIT_OUTPUT_EXISTS = 2

const OPTIONS = {
  'out': { type: 'string' },
  'styling': { type: 'string' },
  'palette': { type: 'string' },
  'palette-only': { type: 'boolean' },
  'color-scheme': { type: 'string' },
  'dark-class': { type: 'string' },
  'dark-attr': { type: 'string' },
  'ts': { type: 'boolean' },
  'js': { type: 'boolean' },
  'scheduler': { type: 'boolean' },
  'no-scheduler': { type: 'boolean' }, // parseArgs reads `--no-` itself only from Node 22.4
  'prefix': { type: 'string' },
  'force': { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  'list': { type: 'boolean' },
  'json': { type: 'boolean' },
  'yes': { type: 'boolean', short: 'y' },
  'help': { type: 'boolean', short: 'h' },
} as const

type Flags = {
  [K in keyof typeof OPTIONS]?: (typeof OPTIONS)[K]['type'] extends 'string' ? string : boolean
}

export async function runCli(entry: ForkEntry, pkg: CliPackage | null, io: CliIo): Promise<number> {
  // known before the arguments are read, so their errors are JSON too. Not after `--`
  const dashDash = io.argv.indexOf('--')
  let json = (dashDash === -1 ? io.argv : io.argv.slice(0, dashDash)).includes('--json')
  const prompter = createPrompter(io.stdin, io.stderr) // opens the terminal only when it first asks

  try {
    const { flags, positionals } = readArgs(io.argv)
    json = Boolean(flags.json)
    const { framework } = entry.templates
    if (pkg && pkg.name !== framework.packageName) {
      pkg = null // not run from the framework's package, as from this package's own build output
    }
    const packageName = pkg ? pkg.name : framework.packageName
    const version = pkg ? pkg.version : entry.templates.version

    if (flags.help) {
      const usage = getUsage(entry)
      io.stdout.write(json ? JSON.stringify({ schemaVersion: SCHEMA_VERSION, ok: true, usage }, null, 2) + '\n' : usage)
      return EXIT_OK
    }
    if (positionals[0] !== SUBCOMMAND) {
      throw new CliError(
        'UNSUPPORTED_VARIANT',
        positionals[0]
          ? `Unknown command "${positionals[0]}". The command is ${SUBCOMMAND}`
          : `No command given. The command is ${SUBCOMMAND}`,
      )
    }
    if (positionals.length > 2) {
      throw new CliError('UNSUPPORTED_VARIANT', `Unexpected arguments: ${positionals.slice(2).join(' ')}`)
    }
    if (pkg && pkg.version !== entry.templates.version) {
      throw new CliError(
        'VERSION_MISMATCH',
        `This CLI's templates are from ${entry.templates.version}, but it runs from ${pkg.name}@${pkg.version}. Reinstall ${pkg.name}`,
      )
    }

    if (flags.list) {
      io.stdout.write(formatListing(entry, packageName, version, json))
      return EXIT_OK
    }

    // everything the command alone says is checked before anything is asked
    const paletteOnly = Boolean(flags['palette-only'])
    checkFlags(flags, entry, packageName, paletteOnly)
    const colorScheme = framework.noPalettes ? null : readColorScheme(flags)
    const listing = entry.listThemes()
    let theme = positionals[1]
    if (theme !== undefined) {
      checkTheme(theme)
    }

    const interactive = Boolean(io.stdin.isTTY) && !json
    const ask = interactive && !flags.yes ? prompter : null // --yes takes what was detected, without asking
    if (!interactive) {
      const missing = [theme === undefined && '<theme>', flags.out === undefined && '--out'].filter(Boolean)
      if (missing.length) {
        throw new CliError('INPUT_MISSING', `Missing ${missing.join(' and ')}. Themes: ${THEME_NAMES.join(', ')}`)
      }
    }

    if (theme === undefined) {
      // what the generator would refuse whatever the theme, before asking for one
      checkWithGenerator(entry, { ...flags, palette: undefined }, 'classic', colorScheme, paletteOnly)
      theme = await prompter.choose('Theme', listing.themes.map((item) => item.name), 'classic')
    }
    const themeListing = listing.themes.find((item) => item.name === theme)!
    checkWithGenerator(entry, flags, theme as ThemeName, colorScheme, paletteOnly)

    let outDir = flags.out
    if (outDir === undefined) {
      outDir = await prompter.text('Directory to write the fork into', framework.name === 'angular' ? 'src/app/calendar-theme' : 'src/calendar-theme')
    }
    outDir = toDisplayPath(outDir)
    if (/[\x00-\x1f\x7f\u2028\u2029]/.test(outDir)) {
      throw new CliError('UNSUPPORTED_VARIANT', '--out has a control character, such as a line break, in it')
    }
    const outPath = resolve(io.cwd, outDir)
    const project = detectProject(outPath)
    const warnings = [...project.warnings]

    // the fork's templates use @if and @for, which Angular 16 can't compile. A palette-only fork has no templates
    if (framework.name === 'angular' && !paletteOnly && project.angularMajor !== null && project.angularMajor < 17) {
      throw new CliError(
        'UNSUPPORTED_VARIANT',
        `The project has Angular ${project.angularMajor}, and the fork's components use Angular 17's control flow (@if, @for). Upgrade to Angular 17 first`,
      )
    }

    // without a package.json, what it would have said must be in the command, all of it named at once
    if (!project.packageJsonPath && !ask && !paletteOnly) {
      const missing = [
        flags.styling === undefined && '--styling',
        !flags.scheduler && !flags['no-scheduler'] && '--scheduler or --no-scheduler',
        !framework.typescriptOnly && !flags.ts && !flags.js && '--ts or --js',
      ].filter(Boolean)
      if (missing.length) {
        throw new CliError(
          'INPUT_MISSING',
          `No readable package.json above ${outDir} to detect them from, so the command needs ${missing.join(', ')}`,
        )
      }
    }

    // all of ForkOptions, or MUI's without a color scheme
    const options: Partial<ForkOptions> & { theme: ThemeName } = { theme: theme as ThemeName, outDir }
    if (colorScheme) {
      options.colorScheme = colorScheme
    }
    if (paletteOnly) {
      options.paletteOnly = true
    }
    if (colorScheme === 'class') {
      options.darkClass = flags['dark-class'] ?? 'dark'
    } else if (colorScheme === 'attr') {
      options.darkAttr = flags['dark-attr'] ?? 'data-color-scheme'
    }

    if (flags.palette !== undefined) {
      options.palette = flags.palette
    } else if (ask && themeListing.palettes.length > 1) {
      options.palette = await ask.choose('Palette', themeListing.palettes, themeListing.defaultPalette!)
    }

    if (!paletteOnly) {
      options.styling = await chooseStyling(flags, framework.stylings, project, ask)
      options.scheduler = await chooseScheduler(flags, project, ask, framework.name === 'vanilla')
      options.typescript = framework.typescriptOnly ? true : await chooseTypescript(flags, project, ask)
      if (flags.prefix !== undefined) {
        options.prefix = flags.prefix
      }
    }

    prompter.close()

    const result = generate(entry, options)
    const fileNames = Object.keys(result.files)
    const files = fileNames.map((name) => joinDisplayPath(outDir!, name))
    warnings.push(...result.warnings)

    // what a write would find, checked for a dry run too, so it says what the real run would do
    checkOutDir(outPath, outDir)
    const existing = fileNames.filter((name) => {
      const stats = lstatOrNull(join(outPath, name))
      if (stats && !stats.isFile() && !stats.isSymbolicLink()) {
        throw new CliError('WRITE_FAILED', `${joinDisplayPath(outDir!, name)} is there, and isn't a file`)
      }
      return Boolean(stats) // a symbolic link counts, even to nothing: it's replaced, never followed
    })
    if (existing.length && !flags.force) {
      throw new CliError(
        'OUTPUT_EXISTS',
        `These files are already there, and --force wasn't passed, so nothing was written: ${existing.map((name) => joinDisplayPath(outDir!, name)).join(', ')}`,
        existing.map((name) => joinDisplayPath(outDir!, name)),
      )
    }

    if (!flags['dry-run']) {
      writeFiles(outPath, outDir, result.files, Boolean(flags.force))
    }

    const report = {
      schemaVersion: SCHEMA_VERSION,
      ok: true,
      package: packageName,
      version,
      theme,
      palette: themeListing.palettes.length ? (options.palette ?? themeListing.defaultPalette) : null,
      paletteOnly,
      styling: options.styling ?? null,
      scheduler: paletteOnly ? null : options.scheduler!,
      typescript: paletteOnly ? null : options.typescript!,
      colorScheme: options.colorScheme ?? null,
      outDir,
      dryRun: Boolean(flags['dry-run']),
      files,
      wiring: getWiring(result, outDir),
      warnings,
    }

    if (json) {
      io.stdout.write(JSON.stringify(report, null, 2) + '\n')
    } else {
      for (const warning of warnings) {
        io.stderr.write(`Warning: ${warning}\n`)
      }
      io.stdout.write(formatReport(report, result))
    }
    return EXIT_OK
  } catch (error) {
    prompter.close()
    return reportError(error, json, io)
  }
}

function readArgs(argv: string[]): { flags: Flags, positionals: string[] } {
  try {
    const { values, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true })
    return { flags: values as Flags, positionals }
  } catch (error) {
    throw new CliError('UNSUPPORTED_VARIANT', (error as Error).message)
  }
}

/*
What can be refused from the flags alone
*/
function checkFlags(flags: Flags, entry: ForkEntry, packageName: string, paletteOnly: boolean): void {
  const { framework } = entry.templates
  if (framework.noPalettes) {
    const given = (['palette', 'palette-only', 'color-scheme', 'dark-class', 'dark-attr'] as const)
      .filter((name) => flags[name] !== undefined)
    if (given.length) {
      throw new CliError(
        'UNSUPPORTED_VARIANT',
        `${packageName} forks take their colors from the app's MUI theme, so ${given.map((name) => '--' + name).join(', ')} don't apply`,
      )
    }
  }
  if (!paletteOnly && !framework.stylings.length) {
    throw new CliError(
      'UNSUPPORTED_VARIANT',
      `${packageName} forks palettes only, with --palette-only, until the Web Component has a way to load a forked theme's CSS`,
    )
  }
  if (flags.out === '') {
    throw new CliError('UNSUPPORTED_VARIANT', '--out is empty')
  }
  if (!paletteOnly) { // a palette-only fork ignores them (FORK-CLI.md, section 3)
    if (flags.ts && flags.js) {
      throw new CliError('UNSUPPORTED_VARIANT', 'Pass --ts or --js, not both')
    }
    if (flags.scheduler && flags['no-scheduler']) {
      throw new CliError('UNSUPPORTED_VARIANT', 'Pass --scheduler or --no-scheduler, not both')
    }
    if (flags.js && framework.typescriptOnly) {
      throw new CliError('UNSUPPORTED_VARIANT', `${packageName} forks are TypeScript`)
    }
    if (flags.styling !== undefined && !(framework.stylings as string[]).includes(flags.styling)) {
      throw new CliError('UNSUPPORTED_VARIANT', `Unknown or unsupported styling "${flags.styling}". Stylings: ${framework.stylings.join(', ')}`)
    }
  }
  const colorScheme = flags['color-scheme']
  if (flags['dark-class'] !== undefined && colorScheme !== 'class') {
    throw new CliError('UNSUPPORTED_VARIANT', '--dark-class goes with --color-scheme class')
  }
  if (flags['dark-attr'] !== undefined && colorScheme !== 'attr') {
    throw new CliError('UNSUPPORTED_VARIANT', '--dark-attr goes with --color-scheme attr')
  }
  if (flags.prefix !== undefined && (paletteOnly || (flags.styling !== undefined && flags.styling !== 'css'))) {
    throw new CliError('UNSUPPORTED_VARIANT', '--prefix goes with --styling css')
  }
}

/*
What the generator would refuse once everything is chosen, refused now, before anything is asked: a
palette the theme doesn't have, a bad prefix or dark-mode name. A styling not yet chosen is taken as
css when there's a prefix (the only styling it goes with), or else as the first the framework has
*/
function checkWithGenerator(entry: ForkEntry, flags: Flags, theme: ThemeName, colorScheme: ColorScheme | null, paletteOnly: boolean): void {
  const { framework } = entry.templates
  try {
    normalizeOptions(entry.templates, {
      theme,
      colorScheme: colorScheme ?? undefined,
      darkClass: colorScheme === 'class' ? flags['dark-class'] ?? 'dark' : undefined,
      darkAttr: colorScheme === 'attr' ? flags['dark-attr'] ?? 'data-color-scheme' : undefined,
      palette: flags.palette,
      paletteOnly: paletteOnly || undefined,
      styling: paletteOnly ? undefined : (flags.styling as Styling | undefined) ?? (flags.prefix !== undefined ? 'css' : framework.stylings[0]),
      typescript: !flags.js,
      prefix: flags.prefix,
      outDir: flags.out,
    })
  } catch (error) {
    toCliError(error)
  }
}

function checkTheme(theme: string): void {
  if (theme === 'bootstrap5') {
    throw new CliError('UNSUPPORTED_VARIANT', 'The Bootstrap 5 theme can\'t be forked yet')
  }
  if (!(THEME_NAMES as string[]).includes(theme)) {
    throw new CliError('UNSUPPORTED_VARIANT', `Unknown theme "${theme}". Themes: ${THEME_NAMES.join(', ')}`)
  }
}

function readColorScheme(flags: Flags): ColorScheme {
  const value = flags['color-scheme'] ?? 'prop' // the stock theme's [data-color-scheme=dark]
  if (!(COLOR_SCHEMES as string[]).includes(value)) {
    throw new CliError('UNSUPPORTED_VARIANT', `Unknown color scheme "${value}". Color schemes: ${COLOR_SCHEMES.join(', ')}`)
  }
  return value as ColorScheme
}

async function chooseStyling(
  flags: Flags,
  stylings: Styling[],
  project: ProjectInfo,
  ask: Prompter | null,
): Promise<Styling> {
  const majors = project.tailwind ? project.tailwind.majors : null
  const isTailwind3 = majors !== null && Math.max(...majors) < 4 // no version it could be is 4
  let styling = flags.styling as Styling | undefined

  if (styling === undefined) {
    // Tailwind only when it's known to be 4: a Tailwind 3 fork would break, and a css one works anywhere
    const detected: Styling = majors !== null && Math.min(...majors) >= 4 ? 'tailwind' : 'css'
    const choices = isTailwind3 ? stylings.filter((item) => item !== 'tailwind') : stylings
    styling = ask ? await ask.choose('Styling', choices, detected) as Styling : detected
  }

  if (styling === 'tailwind' && isTailwind3) {
    throw new CliError(
      'UNSUPPORTED_VARIANT',
      `The project has Tailwind ${Math.max(...majors!)}, and a Tailwind fork needs Tailwind 4. Upgrade to Tailwind 4 first, or fork with --styling css`,
    )
  }
  if (flags.prefix !== undefined && styling !== 'css') {
    throw new CliError('UNSUPPORTED_VARIANT', '--prefix goes with --styling css')
  }
  return styling
}

async function chooseScheduler(flags: Flags, project: ProjectInfo, ask: Prompter | null, isVanilla: boolean): Promise<boolean> {
  if (flags.scheduler || flags['no-scheduler']) {
    return Boolean(flags.scheduler)
  }
  const question = isVanilla
    ? 'Write the scheduler\'s plugin module too, for the premium views?'
    : 'Write the Scheduler component too, for the premium views?'
  return ask ? ask.confirm(question, project.scheduler) : project.scheduler
}

async function chooseTypescript(flags: Flags, project: ProjectInfo, ask: Prompter | null): Promise<boolean> {
  if (flags.ts || flags.js) {
    return Boolean(flags.ts)
  }
  return ask ? ask.confirm('TypeScript?', project.typescript) : project.typescript
}

function generate(entry: ForkEntry, options: AnyForkOptions): ForkResult {
  try {
    return entry.forkTheme(options)
  } catch (error) {
    return toCliError(error)
  }
}

/*
Section 7's `wiring`: the generator's instructions, with the fork's own paths, relative to its
directory there, relative to the directory the command ran in, since the CLI can't know which of the
app's files imports them. The stylesheets as imports (`./src/calendar-theme/palette.css`), each
component's file as a path, as `files` has it
*/
function getWiring(result: ForkResult, outDir: string) {
  const { instructions } = result
  return {
    removeImports: instructions.removeImports,
    addImports: instructions.addImports.map((file) => toImportPath(joinDisplayPath(outDir, file))),
    components: instructions.components.map((component) => ({ ...component, file: joinDisplayPath(outDir, component.file) })),
    keepImports: instructions.keepImports,
    steps: instructions.steps,
  }
}

function reportError(error: unknown, json: boolean, io: CliIo): number {
  let cliError: CliError
  if (error instanceof CliError) {
    cliError = error
  } else if (error instanceof PromptCancelled) {
    cliError = new CliError('INPUT_MISSING', 'Cancelled')
  } else {
    const message = error instanceof Error ? error.stack || error.message : String(error)
    cliError = new CliError('INTERNAL_ERROR', `The fork CLI failed. Please report this: ${message}`)
  }

  if (json) {
    const body: Record<string, unknown> = { code: cliError.code, message: cliError.message }
    if (cliError.files) {
      body.files = cliError.files
    }
    io.stdout.write(JSON.stringify({ schemaVersion: SCHEMA_VERSION, ok: false, error: body }, null, 2) + '\n')
  } else {
    io.stderr.write(`Error (${cliError.code}): ${cliError.message}\n`)
    if (cliError.code === 'UNSUPPORTED_VARIANT' || cliError.code === 'INPUT_MISSING') {
      io.stderr.write(`Run with --help for the options, or ${SUBCOMMAND} --list for the themes\n`)
    }
  }
  return cliError.code === 'OUTPUT_EXISTS' ? EXIT_OUTPUT_EXISTS : EXIT_ERROR
}
