import type { FrameworkAdapter, StockImports } from './framework.ts'
import type { ThemeName } from './types.ts'

/*
Where a framework package keeps a stock theme and its stylesheets, as the wiring steps name them, ex:
@fullcalendar/react/themes/classic/theme.css. The same layout in every framework package, unless its
adapter says otherwise
*/
export function getStockImports(framework: FrameworkAdapter, theme: ThemeName, palettes: string[]): StockImports {
  if (framework.getStockImports) {
    return framework.getStockImports(theme, palettes)
  }
  return getPackageStockImports(framework.packageName, theme, palettes)
}

export function getPackageStockImports(packageName: string, theme: ThemeName, palettes: string[]): StockImports {
  const themePath = `${packageName}/themes/${theme}`
  return {
    theme: themePath,
    themeCss: `${themePath}/theme.css`,
    palettes: palettes.map((palette) => (palette ? `${themePath}/palettes/${palette}.css` : `${themePath}/palette.css`)),
    skeleton: `${packageName}/skeleton.css`,
  }
}
