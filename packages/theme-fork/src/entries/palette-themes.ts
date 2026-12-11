import { type ThemeName, type ThemeTemplate, THEME_NAMES } from '../core/types.ts'
import { palettes } from '../templates/palettes.generated.ts'

/*
The stock themes' palettes alone, for the Web Component, which forks nothing else. A module of its
own, apart from stock-themes.ts, so the build's shared chunks don't give the Web Component's entry
the stock themes' stylesheets
*/
export function getPaletteThemes(): Record<ThemeName, ThemeTemplate> {
  const themes = {} as Record<ThemeName, ThemeTemplate>
  for (const name of THEME_NAMES) {
    themes[name] = getPaletteTheme(name)
  }
  return themes
}

export function getPaletteTheme(name: ThemeName): ThemeTemplate {
  return {
    files: null,
    stylesheet: null,
    palettes: palettes[name].palettes as Record<string, string>,
    defaultPalette: palettes[name].defaultPalette,
  }
}
