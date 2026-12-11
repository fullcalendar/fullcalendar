import type { FrameworkAdapter } from '../core/framework.ts'
import { getPackageStockImports } from '../core/stock-imports.ts'

const PACKAGE_NAME = '@fullcalendar/web-component'

/*
The Web Component forks palettes only, until it has a public way to add CSS to its shadow root
(FORK-CLI.md, "Decided"): custom properties inherit into the shadow root, classes don't. With no
stylings, the generator takes only palette-only forks, and refuses the rest with UNSUPPORTED_VARIANT.
*/
export const webComponentAdapter: FrameworkAdapter = {
  name: 'web-component',
  packageName: PACKAGE_NAME,
  stylings: [],

  getStockImports(theme, palettes) {
    const stock = getPackageStockImports(PACKAGE_NAME, theme, palettes)
    // the stylesheets that go in the shadow root are modules
    return {
      ...stock,
      themeCss: `${stock.theme}/theme.styles`,
      skeleton: `${PACKAGE_NAME}/skeleton.styles`,
    }
  },
}
