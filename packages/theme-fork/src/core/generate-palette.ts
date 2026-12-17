import { finishFiles } from './files.ts'
import { type NormalizedOptions, formatCommand, normalizeOptions } from './options.ts'
import { describeDarkSelector, transformPalette } from './palette.ts'
import { getStockImports } from './stock-imports.ts'
import type { AnyForkOptions, ForkResult, ForkTemplates, ThemeTemplate } from './types.ts'

/*
Generates a palette-only fork: the theme's palette.css alone, its dark block's selector the app's way
of switching to dark mode. The Web Component's only kind of fork, and any framework's with
`paletteOnly` (generate.ts)
*/
export function generatePaletteFork(templates: ForkTemplates, input: AnyForkOptions): ForkResult {
  const { options, theme } = normalizeOptions(templates, input)
  return forkPalette(templates, theme, options)
}

export function forkPalette(
  templates: ForkTemplates,
  theme: ThemeTemplate,
  options: NormalizedOptions,
): ForkResult {
  const { framework } = templates
  const stock = getStockImports(framework, options.theme, Object.keys(theme.palettes))
  const out = options.outDir.replace(/\/$/, '')
  const where = framework.stockStylesheetsIn
  const steps: string[] = []

  if (where) {
    steps.push(`Remove the stock palette from ${where}: ${stock.palettes.join(' or ')}`)
    steps.push(`Add ${out}/palette.css there in its place`)
  } else {
    steps.push(`Remove the import of the stock palette: ${stock.palettes.join(' or ')}`)
    steps.push(`Import ${out}/palette.css in its place`)
  }
  const target = framework.name === 'web-component' ? '<full-calendar> or an ancestor' : undefined
  steps.push(`Dark mode now follows ${describeDarkSelector(options.colorScheme!, options.darkClass, options.darkAttr, target)}`)

  const { command, header } = getProvenance(templates, theme, options)
  return {
    files: finishFiles({ 'palette.css': getPaletteCss(theme, options) }, header),
    command,
    instructions: {
      removeImports: stock.palettes,
      keepImports: [stock.skeleton, stock.theme, stock.themeCss],
      addImports: ['palette.css'],
      components: [],
      steps,
    },
    warnings: [],
  }
}

/*
The chosen palette, its dark block's selector the app's way of switching to dark mode
*/
export function getPaletteCss(theme: ThemeTemplate, options: NormalizedOptions): string {
  return transformPalette(theme.palettes[options.palette], options.colorScheme!, options.darkClass, options.darkAttr)
}

/*
The command that writes the fork again, and the provenance header that names it, for a stock theme's
fork, palette-only or not
*/
export function getProvenance(
  templates: ForkTemplates,
  theme: ThemeTemplate,
  options: NormalizedOptions,
): { command: string, header: string[] } {
  const { packageName } = templates.framework
  const command = formatCommand(packageName, options, Boolean(theme.defaultPalette))
  return {
    command,
    header: [
      // an MUI theme is the package's <theme>/, the others its themes/<theme>/
      `Forked from ${packageName}@${templates.version} ${templates.framework.noPalettes ? '' : 'themes/'}${options.theme}` +
        (options.palette ? `, palette ${options.palette}` : ''),
      'Command: ' + command,
    ],
  }
}
