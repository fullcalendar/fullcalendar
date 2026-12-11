import { SUBCOMMAND } from '../core/options.ts'
import type { ForkResult } from '../core/types.ts'
import type { ForkEntry } from '../entries/bind.ts'

/*
What the CLI prints: the report of a fork, the themes it can fork (--list), and its usage (--help)
*/

// the version of every JSON object the CLI prints (FORK-CLI.md, section 7)
export const SCHEMA_VERSION = 1

type Report = {
  theme: string
  styling: string | null
  paletteOnly: boolean
  scheduler: boolean | null
  typescript: boolean | null
  outDir: string
  dryRun: boolean
  files: string[]
}

export function formatReport(report: Report, result: ForkResult): string {
  const what = report.paletteOnly
    ? `${report.theme}'s palette`
    : `${report.theme} (${[
      report.styling,
      report.scheduler ? 'with the Scheduler' : 'without the Scheduler',
      report.typescript ? 'TypeScript' : 'JavaScript',
    ].join(', ')})`
  const lines = [
    report.dryRun ? `Would fork ${what} into ${report.outDir} (a dry run: nothing written):` : `Forked ${what} into ${report.outDir}:`,
    ...report.files.map((file) => `  ${file}`),
    '',
    'To wire it in:',
    ...result.instructions.steps.map((step, i) => `  ${i + 1}. ${step}`),
  ]
  return lines.join('\n') + '\n'
}

export function formatListing(entry: ForkEntry, packageName: string, version: string, json: boolean): string {
  const listing = entry.listThemes()
  const paletteOnly = !listing.stylings.length
  const noPalettes = Boolean(entry.templates.framework.noPalettes)
  if (json) {
    return JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      ok: true,
      package: packageName,
      version,
      themes: listing.themes,
      stylings: listing.stylings,
      colorSchemes: listing.colorSchemes,
      paletteOnly,
    }, null, 2) + '\n'
  }

  const width = Math.max(...listing.themes.map((theme) => theme.name.length))
  const lines = [
    `${packageName}@${version} forks these themes:`,
    ...listing.themes.map((theme) => `  ${theme.name.padEnd(width)}  ${
      noPalettes
        ? ''
        : theme.palettes.length
          ? 'palettes: ' + theme.palettes.map((name) => name === theme.defaultPalette ? `${name} (default)` : name).join(', ')
          : 'one palette'
    }`.trimEnd()),
    '',
    paletteOnly
      ? 'Palettes only (--palette-only), until the Web Component has a way to load a forked theme\'s CSS'
      : `Stylings: ${listing.stylings.join(', ')}`,
    noPalettes
      ? 'The colors come from the app\'s MUI theme, so there are no palettes or color schemes'
      : `Color schemes: ${listing.colorSchemes.join(', ')}`,
    ...(noPalettes ? [] : ['The Bootstrap 5 theme can\'t be forked yet']),
  ]
  return lines.join('\n') + '\n'
}

export function getUsage(entry: ForkEntry): string {
  const { framework } = entry.templates
  const command = 'npx ' + framework.packageName
  if (!framework.stylings.length) {
    return `Usage: ${command} ${SUBCOMMAND} <theme> --palette-only [options]

Writes an editable copy of a stock theme's palette into the project. The Web Component forks palettes
only, until it has a way to load a forked theme's CSS.

Options:
  --out <dir>             Where to write palette.css. Asked for at a terminal, required otherwise
  --palette <name>        The theme's palette, ex: indigo. Default: the theme's default
  --palette-only          Write only palette.css. Required
  --color-scheme <mode>   How the app switches to dark mode: prop (default), class, attr or media
  --dark-class <name>     With --color-scheme class. Default: dark
  --dark-attr <name>      With --color-scheme attr, matched as [<name>=dark]. Default: data-color-scheme
${COMMON_USAGE}`
  }

  const isVanilla = framework.name === 'vanilla'
  const stylings = framework.stylings.map((styling) => styling === 'tailwind' ? 'tailwind (Tailwind 4)' : styling)
  return `Usage: ${command} ${SUBCOMMAND} <theme> [options]

${framework.noPalettes
    ? 'Writes an editable copy of an MUI theme\'s components into the project. Its colors come from the\napp\'s MUI theme, so it takes no palette or color scheme.'
    : 'Writes an editable copy of a stock theme into the project.'}

Options:
  --out <dir>             Where to write the fork. Asked for at a terminal, required otherwise
  --styling <method>      ${stylings.slice(0, -1).join(', ')} or ${stylings[stylings.length - 1]}. Detected from package.json
${framework.noPalettes ? '' : `  --palette <name>        The theme's palette, ex: indigo. Default: the theme's default
  --palette-only          Write only palette.css
  --color-scheme <mode>   How the app switches to dark mode: prop (default), class, attr or media
  --dark-class <name>     With --color-scheme class. Default: dark
  --dark-attr <name>      With --color-scheme attr, matched as [<name>=dark]. Default: data-color-scheme
`}${framework.typescriptOnly
    ? '  --ts                    The fork is TypeScript, always\n'
    : '  --ts, --js              TypeScript or JavaScript. Detected from tsconfig.json\n'
}  --scheduler, --no-scheduler
                          Whether to write ${isVanilla ? 'the scheduler\'s plugin module' : 'the Scheduler component'}. Detected from package.json
  --prefix <str>          The class prefix of a css fork. Default: fc-<theme>-
${COMMON_USAGE}`
}

const COMMON_USAGE = `  --force                 Overwrite files already in --out
  --dry-run               Say what would be written, and write nothing
  --list                  List the themes, palettes and stylings this version forks
  --json                  Print the result as JSON, and never ask
  -y, --yes               Take what was detected without asking
  -h, --help              Show this

Exit codes: 0 done, 1 bad arguments or unsupported, 2 files already in --out (nothing written)
`
