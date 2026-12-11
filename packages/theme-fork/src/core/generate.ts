import { unpackClassStrings, unpackPositions } from './class-strings.ts'
import { STYLES_VAR, getClassStarts, transformClassStrings } from './class-tokens.ts'
import { EditableCode } from './edits.ts'
import { finishFiles } from './files.ts'
import type { ForkFile } from './fork-file.ts'
import type { ComponentAdapter } from './framework.ts'
import { forkPalette, getPaletteCss, getProvenance } from './generate-palette.ts'
import { type NormalizedOptions, normalizeOptions } from './options.ts'
import { describeDarkSelector } from './palette.ts'
import { getStockImports } from './stock-imports.ts'
import { writeStylesheet } from './stylesheet.ts'
import { type AnyForkOptions, type ForkResult, type ForkTemplates, type ThemeTemplate, type WiringInstructions, ThemeForkError } from './types.ts'

/*
Generates a fork of a stock theme: its files, by name, and how to wire them into the app. Pure: it
reads only its arguments, so it runs in a browser as well as in the CLI. It parses nothing: the build
wrote each file of the fork (fork-file.ts), and this applies the edits of the fork's styling and
language, renames its classes, and picks its stylesheet's rules.
*/
export function generateThemeFork(templates: ForkTemplates<ComponentAdapter>, input: AnyForkOptions): ForkResult {
  const { options, theme, warnings } = normalizeOptions(templates, input)
  if (options.paletteOnly) {
    return forkPalette(templates, theme, options, warnings)
  }
  const { framework } = templates
  if (!theme.files || !theme.stylesheet) {
    throw new Error(`${framework.packageName}'s templates have no stock theme to fork: use its own entry point's forkTheme`)
  }

  const stylesheet = options.styling === 'tailwind' ? null : writeStylesheet(theme.stylesheet, options)
  if (options.styling === 'css' && options.colorScheme === 'class' && stylesheet!.classNames.some((name) => options.prefix + name === options.darkClass)) {
    throw new ThemeForkError(
      'UNSUPPORTED_VARIANT',
      `The dark class "${options.darkClass}" is the name of one of the fork's own classes. Choose another, or another prefix`,
    )
  }

  const files: Record<string, string> = {}
  for (const file of theme.files) {
    if (options.scheduler || !file.scheduler) {
      files[getFileName(file.name, options.typescript)] = writeForkFile(file, options, stylesheet?.moduleNames ?? null)
    }
  }

  if (stylesheet) {
    files[stylesheet.fileName] = stylesheet.css
  }
  if (!framework.noPalettes) {
    files['palette.css'] = (stylesheet?.classless ? stylesheet.classless + '\n' : '') + getPaletteCss(theme, options)
  }

  const { command, header } = getProvenance(templates, theme, options)
  const fileNames = Object.keys(files)

  return {
    files: finishFiles(files, header),
    command,
    instructions: framework.getInstructions
      ? framework.getInstructions(theme, options, fileNames)
      : getInstructions(framework, theme, options, fileNames),
    warnings,
  }
}

/*
A file of the fork: the build's, for a css fork in TypeScript, with the TypeScript strip's edits for
JavaScript, then the fork's styling's. In that order, so an insertion of the styling's, like a
css-modules fork's import, stays where a line the strip removed was
*/
export function writeForkFile(
  file: ForkFile,
  options: Pick<NormalizedOptions, 'styling' | 'typescript' | 'prefix'>,
  moduleNames: Map<string, string> | null,
): string {
  const s = new EditableCode(file.code)
  if (!options.typescript) {
    s.apply(file.edits.javascript)
  }

  if (options.styling === 'tailwind') {
    s.apply(file.edits.tailwind)
  } else if (options.styling === 'css-modules') {
    s.apply(file.edits.cssModules)
    transformClassStrings(unpackClassStrings(file.classStrings!), s, {
      getName: (className) => moduleNames!.get(className)!,
      stylesVar: STYLES_VAR,
    })
  } else {
    const strings = file.classStrings ? unpackClassStrings(file.classStrings) : []
    for (const pos of [...getClassStarts(file.code, strings), ...unpackPositions(file.prefixAt)]) {
      s.prependRight(pos, options.prefix!)
    }
  }
  return s.toString()
}

/*
The file's name in the fork: a JavaScript fork's .tsx and .ts are .jsx and .js
*/
function getFileName(name: string, typescript: boolean): string {
  return typescript ? name : name.replace(/\.ts(x?)$/, '.js$1')
}

function getInstructions(
  framework: ComponentAdapter,
  theme: ThemeTemplate,
  options: NormalizedOptions,
  fileNames: string[],
): WiringInstructions {
  const stock = getStockImports(framework, options.theme, Object.keys(theme.palettes))
  const out = options.outDir.replace(/\/$/, '')
  const stylesheets = fileNames.filter((name) => name === 'theme.css' || name === 'palette.css')
    .sort((a) => (a === 'theme.css' ? -1 : 1))
  const steps: string[] = []

  const where = framework.stockStylesheetsIn
  const components = framework.getComponents(options)
  const removeImports = [stock.theme, stock.themeCss, ...stock.palettes]

  if (where) {
    steps.push(`Remove the stock theme's import, ${stock.theme}, and its stylesheets from ${where}: ${[stock.themeCss, ...stock.palettes].join(', ')}`)
  } else {
    steps.push(`Remove the stock theme's imports: ${removeImports.join(', ')}`)
  }
  if (framework.stylesInComponent) {
    steps.push(`Keep ${stock.skeleton}${where ? ' there' : ''}. The fork's stylesheets come with its components`)
  } else {
    steps.push(`Import ${stylesheets.map((name) => `${out}/${name}`).join(' and ')}, and keep ${stock.skeleton}`)
  }
  steps.push(framework.getRenderStep(components, out))
  if (framework.getContentStep) {
    steps.push(framework.getContentStep(components, out))
  }
  if (options.styling === 'tailwind') {
    steps.push(`Make sure Tailwind 4 scans ${out}, which it does by default unless the folder is git-ignored`)
  }
  steps.push(`Dark mode follows ${describeDarkSelector(options.colorScheme!, options.darkClass, options.darkAttr)}`)

  return {
    removeImports,
    keepImports: [stock.skeleton],
    addImports: framework.stylesInComponent ? [] : stylesheets,
    components,
    steps,
  }
}
