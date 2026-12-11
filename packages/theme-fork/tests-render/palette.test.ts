/*
Each palette-only fork (every palette with every dark-mode technique, write-forks.ts), next to the
stock palette: the same variables in light mode; the stock's dark values once the fork's technique
switches it to dark (a class, an attribute, the calendar's `data-color-scheme`, or an emulated
`prefers-color-scheme: dark`); and light ones in print, however dark the page is. The variables are
read where a calendar would inherit them. The dark cases in matrix.ts render a calendar with them.
*/
import { describe, expect, it } from 'vitest'
import type { ColorScheme } from '../src/core/types.ts'
import { getPaletteCases } from './matrix.ts'
import { getStockPaletteCss } from './stock.ts'
import { SIZE, emulateMedia, getForkStylesheet, inDarkMode, inlineStyles } from './lib.ts'

describe('palettes and dark mode', () => {
  for (const paletteCase of getPaletteCases(SIZE)) {
    it(`${paletteCase.id}: light, dark, and light in print`, async () => {
      const stockCss = getStockPaletteCss('vanilla', paletteCase.theme, paletteCase.palette)
      const forkCss = await getForkStylesheet(`${paletteCase.id}/palette.css`)

      const light = await readVariables(stockCss, null)
      const dark = await readVariables(stockCss, 'stock')
      expect(Object.keys(light).length, 'the stock palette\'s variables').toBeGreaterThan(10)
      expect(dark, 'the stock palette in dark mode').not.toEqual(light)

      expect(await readVariables(forkCss, null), 'light').toEqual(light)
      expect(await readVariables(forkCss, paletteCase.colorScheme), 'dark').toEqual(dark)

      await emulateMedia({ media: 'print' })
      try {
        expect(await readVariables(stockCss, 'stock'), 'the stock palette in print').toEqual(light)
        expect(await readVariables(forkCss, paletteCase.colorScheme), 'print').toEqual(light)
      } finally {
        await emulateMedia({ media: null })
      }
    })
  }
})

/*
Every `--fc-` variable an element in the page inherits, with only the given stylesheet on, in dark mode
set the given way, or in light mode
*/
async function readVariables(css: string, darkMode: 'stock' | ColorScheme | null): Promise<Record<string, string>> {
  const styles = inlineStyles([css])
  styles.enable()
  const el = document.body.appendChild(document.createElement('div'))
  try {
    return await inDarkMode(darkMode, async () => {
      const style = getComputedStyle(el)
      const variables: Record<string, string> = {}
      for (let i = 0; i < style.length; i++) {
        if (style[i].startsWith('--fc-')) {
          variables[style[i]] = style.getPropertyValue(style[i])
        }
      }
      return variables
    })
  } finally {
    el.remove()
    styles.disable()
  }
}
