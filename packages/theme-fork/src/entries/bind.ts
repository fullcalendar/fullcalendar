import type { FrameworkAdapter } from '../core/framework.ts'
import { getColorSchemes } from '../core/options.ts'
import {
  type AnyForkOptions,
  type ColorScheme,
  type ForkResult,
  type ForkTemplates,
  type Styling,
  type ThemeName,
  type ThemeTemplate,
  THEME_NAMES,
} from '../core/types.ts'
import { version } from '../templates/version.generated.ts'

export interface ForkEntry<Adapter extends FrameworkAdapter = FrameworkAdapter> {
  templates: ForkTemplates<Adapter>
  forkTheme(options: AnyForkOptions): ForkResult
  listThemes(): ThemeListing
}

/*
What the installed version can fork, for `--list`
*/
export interface ThemeListing {
  package: string
  version: string
  themes: { name: ThemeName, palettes: string[], defaultPalette: string | null }[]
  stylings: Styling[] // empty when the framework forks palettes only
  colorSchemes: ColorScheme[] // empty for MUI, which takes the app's MUI theme's colors
}

/*
Binds a framework's adapter, its themes, as the build prepared them, and its generator, so a caller
passes only the options. Each entry point passes its own, so it carries only what it forks with: the
stock themes' stylesheets and its framework's forks (stock-themes.ts), MUI's themes, or for the Web
Component the stock palettes alone (palette-themes.ts) and generate-palette.ts
*/
export function bindTemplates<Adapter extends FrameworkAdapter>(
  framework: Adapter,
  themes: Record<ThemeName, ThemeTemplate>,
  generate: (templates: ForkTemplates<Adapter>, options: AnyForkOptions) => ForkResult,
): ForkEntry<Adapter> {
  const templates: ForkTemplates<Adapter> = { framework, version, themes }

  return {
    templates,
    forkTheme: (options) => generate(templates, options),
    listThemes: () => ({
      package: framework.packageName,
      version,
      themes: THEME_NAMES.map((name) => ({
        name,
        palettes: Object.keys(themes[name].palettes).filter(Boolean),
        defaultPalette: themes[name].defaultPalette || null,
      })),
      stylings: [...framework.stylings],
      colorSchemes: getColorSchemes(framework),
    }),
  }
}
