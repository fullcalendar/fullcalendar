import {
  type AnyForkOptions,
  type ColorScheme,
  type ForkOptions,
  type ForkTemplates,
  type Styling,
  type ThemeName,
  type ThemeTemplate,
  COLOR_SCHEMES,
  STYLINGS,
  THEME_NAMES,
  ThemeForkError,
} from './types.ts'

export interface NormalizedOptions {
  theme: ThemeName
  palette: string // '' for Classic
  paletteOnly: boolean
  colorScheme: ColorScheme | null // null for MUI
  darkClass?: string
  darkAttr?: string
  styling: Styling | null // null for a palette-only fork
  typescript: boolean
  scheduler: boolean
  prefix: string | null // only for --styling css
  outDir: string
}

const CLASS_NAME_RE = /^[_a-zA-Z][-\w]*$/ // no leading dash, which a command line reads as a flag
const ATTR_NAME_RE = /^[_a-zA-Z][-\w]*$/

/*
Checks the options against the templates, and fills in the defaults. Throws a ThemeForkError with
section 7's codes.
*/
export function normalizeOptions(templates: ForkTemplates, input: AnyForkOptions): {
  options: NormalizedOptions
  theme: ThemeTemplate
  warnings: string[]
} {
  // MUI's options lack the palette and dark-mode ones, so they read as not given
  const options: Partial<ForkOptions> & { theme: ThemeName } = input
  const warnings: string[] = []
  const { framework } = templates

  if (!options.theme) {
    throw new ThemeForkError('INPUT_MISSING', 'No theme given. Themes: ' + THEME_NAMES.join(', '))
  }
  if ((options.theme as string) === 'bootstrap5') {
    throw new ThemeForkError('UNSUPPORTED_VARIANT', 'The Bootstrap 5 theme can\'t be forked yet')
  }
  const theme = templates.themes[options.theme]
  if (!THEME_NAMES.includes(options.theme) || !theme) {
    throw new ThemeForkError(
      'UNSUPPORTED_VARIANT',
      `Unknown theme "${options.theme}". Themes: ${Object.keys(templates.themes).join(', ')}`,
    )
  }

  if (framework.noPalettes) {
    const given = [
      options.palette !== undefined && 'a palette',
      options.paletteOnly && 'paletteOnly',
      options.colorScheme !== undefined && 'a color scheme',
      options.darkClass !== undefined && 'a dark class',
      options.darkAttr !== undefined && 'a dark attribute',
    ].filter(Boolean)
    if (given.length) {
      throw new ThemeForkError(
        'UNSUPPORTED_VARIANT',
        `${framework.packageName} forks take their colors from the app's MUI theme, so they take no ${given.join(', ')}`,
      )
    }
  }

  const paletteNames = Object.keys(theme.palettes)
  let palette = theme.defaultPalette
  if (options.palette !== undefined) {
    if (!theme.defaultPalette) {
      throw new ThemeForkError('UNSUPPORTED_VARIANT', `The ${options.theme} theme has one palette, and takes no palette name`)
    }
    if (!Object.hasOwn(theme.palettes, options.palette)) {
      throw new ThemeForkError(
        'UNSUPPORTED_VARIANT',
        `The ${options.theme} theme has no "${options.palette}" palette. Palettes: ${paletteNames.join(', ')}`,
      )
    }
    palette = options.palette
  }

  if (!options.colorScheme && !framework.noPalettes) {
    throw new ThemeForkError('INPUT_MISSING', 'No color scheme given. Color schemes: ' + COLOR_SCHEMES.join(', '))
  }
  if (options.colorScheme && !COLOR_SCHEMES.includes(options.colorScheme)) {
    throw new ThemeForkError(
      'UNSUPPORTED_VARIANT',
      `Unknown color scheme "${options.colorScheme}". Color schemes: ${COLOR_SCHEMES.join(', ')}`,
    )
  }
  if (options.colorScheme === 'class') {
    if (!options.darkClass) {
      throw new ThemeForkError('INPUT_MISSING', 'The class color scheme needs a dark class name, ex: dark')
    }
    if (!CLASS_NAME_RE.test(options.darkClass)) {
      throw new ThemeForkError('UNSUPPORTED_VARIANT', `"${options.darkClass}" isn't a valid class name. Give it without the dot`)
    }
  }
  if (options.colorScheme === 'attr') {
    if (!options.darkAttr) {
      throw new ThemeForkError('INPUT_MISSING', 'The attr color scheme needs an attribute name, ex: data-theme')
    }
    if (!ATTR_NAME_RE.test(options.darkAttr)) {
      throw new ThemeForkError('UNSUPPORTED_VARIANT', `"${options.darkAttr}" isn't a valid attribute name`)
    }
  }

  // it goes in the header's comment, which a line break would end (U+2028 and U+2029 too, in JavaScript)
  if (options.outDir && /[\x00-\x1f\x7f\u2028\u2029]/.test(options.outDir)) {
    throw new ThemeForkError('UNSUPPORTED_VARIANT', 'The fork\'s directory has a control character, such as a line break, in its name')
  }

  const paletteOnly = Boolean(options.paletteOnly)
  if (!framework.stylings.length && !options.paletteOnly) {
    throw new ThemeForkError(
      'UNSUPPORTED_VARIANT',
      `${framework.packageName} can only fork a theme's palette. Pass paletteOnly`,
    )
  }

  let styling: Styling | null = null
  let prefix: string | null = null

  if (!paletteOnly) {
    if (!options.styling) {
      throw new ThemeForkError('INPUT_MISSING', 'No styling given. Styling methods: ' + framework.stylings.join(', '))
    }
    if (!STYLINGS.includes(options.styling)) {
      throw new ThemeForkError(
        'UNSUPPORTED_VARIANT',
        `Unknown styling "${options.styling}". Styling methods: ${framework.stylings.join(', ')}`,
      )
    }
    if (!framework.stylings.includes(options.styling)) {
      throw new ThemeForkError(
        'UNSUPPORTED_VARIANT',
        `${framework.packageName} can't fork with ${options.styling}. Styling methods: ${framework.stylings.join(', ')}`,
      )
    }
    styling = options.styling

    if (framework.typescriptOnly && options.typescript === false) {
      throw new ThemeForkError('UNSUPPORTED_VARIANT', `${framework.packageName} forks are always TypeScript`)
    }
    if (options.prefix !== undefined && styling !== 'css') {
      warnings.push(`The prefix is only for the css styling, so "${options.prefix}" isn't used`)
    }
    if (styling === 'css') {
      prefix = options.prefix ?? `fc-${options.theme}-`
      if (prefix === 'fc-') {
        throw new ThemeForkError('UNSUPPORTED_VARIANT', 'The prefix can\'t be a bare "fc-", which is FullCalendar\'s own')
      }
      if (!CLASS_NAME_RE.test(prefix)) {
        throw new ThemeForkError('UNSUPPORTED_VARIANT', `"${prefix}" can't start a class name`)
      }
    }
  }

  return {
    theme,
    warnings,
    options: {
      theme: options.theme,
      palette,
      paletteOnly,
      colorScheme: options.colorScheme ?? null,
      darkClass: options.colorScheme === 'class' ? options.darkClass : undefined,
      darkAttr: options.colorScheme === 'attr' ? options.darkAttr : undefined,
      styling,
      typescript: options.typescript ?? true,
      scheduler: options.scheduler ?? true,
      prefix,
      // no trailing slash, as the CLI passes it, so `command` writes these files to the byte
      outDir: (options.outDir || '.').replace(/(?<=[^/])\/+$/, ''),
    },
  }
}

/*
The CLI's subcommand, after the framework package's name, ex: `npx @fullcalendar/react theme-fork
classic`
*/
export const SUBCOMMAND = 'theme-fork'

/*
The command that makes this fork again, for the provenance header (FORK-CLI.md, section 5). It names
every choice, so it reproduces the fork whatever the project around it.
*/
export function formatCommand(packageName: string, options: NormalizedOptions, hasPalettes: boolean): string {
  // a directory starting with a dash would read as a flag
  const out = options.outDir.startsWith('-') ? ['--out=' + quoteArg(options.outDir)] : ['--out', quoteArg(options.outDir)]
  const args = ['npx', packageName, SUBCOMMAND, options.theme, ...out]

  if (hasPalettes) {
    args.push('--palette', options.palette)
  }
  if (options.paletteOnly) {
    args.push('--palette-only')
  } else {
    args.push('--styling', options.styling!)
    if (options.prefix && options.prefix !== `fc-${options.theme}-`) {
      args.push('--prefix', options.prefix)
    }
  }
  if (options.colorScheme) {
    args.push('--color-scheme', options.colorScheme)
  }
  if (options.darkClass) {
    args.push('--dark-class', options.darkClass)
  }
  if (options.darkAttr) {
    args.push('--dark-attr', options.darkAttr)
  }
  if (!options.paletteOnly) {
    args.push(options.typescript ? '--ts' : '--js')
    args.push(options.scheduler ? '--scheduler' : '--no-scheduler')
  }

  return args.join(' ')
}

function quoteArg(arg: string): string {
  return /^[-\w./@:]+$/.test(arg) ? arg : `'${arg.replace(/'/g, '\'\\\'\'')}'`
}
