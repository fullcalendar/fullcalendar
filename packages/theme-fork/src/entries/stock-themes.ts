import type { ForkFile } from '../core/fork-file.ts'
import { type ThemeName, type ThemeTemplate, THEME_NAMES } from '../core/types.ts'
import { stylesheets } from '../templates/stylesheets.generated.ts'
import { getPaletteTheme } from './palette-themes.ts'

/*
The stock themes, with their stylesheets and palettes, and each one's fork in a framework's language.
Not MUI's, whose themes are its own, nor the Web Component's (palette-themes.ts)
*/
export function getStockThemes(forkFiles: Record<string, ForkFile[]>): Record<ThemeName, ThemeTemplate> {
  const themes = {} as Record<ThemeName, ThemeTemplate>
  for (const name of THEME_NAMES) {
    themes[name] = { ...getPaletteTheme(name), files: forkFiles[name], stylesheet: stylesheets[name] }
  }
  return themes
}
