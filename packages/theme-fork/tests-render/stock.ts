/*
The stock themes the forks are compared with: each framework package's theme plugins, and their
stylesheets, inlined
*/
import type { Framework } from './matrix.ts'
import type { ThemeName } from '../src/core/types.ts'
import { palettes } from '../src/templates/palettes.generated.ts'

// loaded only by the framework's own test file
const STOCK_PLUGINS: Record<Exclude<Framework, 'angular'>, Record<string, () => Promise<{ default: object }>>> = {
  react: {
    classic: () => import('@fullcalendar/react/themes/classic'),
    monarch: () => import('@fullcalendar/react/themes/monarch'),
    forma: () => import('@fullcalendar/react/themes/forma'),
    breezy: () => import('@fullcalendar/react/themes/breezy'),
    pulse: () => import('@fullcalendar/react/themes/pulse'),
  },
  preact: {
    classic: () => import('@fullcalendar/preact/themes/classic'),
    monarch: () => import('@fullcalendar/preact/themes/monarch'),
    forma: () => import('@fullcalendar/preact/themes/forma'),
    breezy: () => import('@fullcalendar/preact/themes/breezy'),
    pulse: () => import('@fullcalendar/preact/themes/pulse'),
  },
  vue3: {
    classic: () => import('@fullcalendar/vue3/themes/classic'),
    monarch: () => import('@fullcalendar/vue3/themes/monarch'),
    forma: () => import('@fullcalendar/vue3/themes/forma'),
    breezy: () => import('@fullcalendar/vue3/themes/breezy'),
    pulse: () => import('@fullcalendar/vue3/themes/pulse'),
  },
  vanilla: {
    classic: () => import('fullcalendar/themes/classic'),
    monarch: () => import('fullcalendar/themes/monarch'),
    forma: () => import('fullcalendar/themes/forma'),
    breezy: () => import('fullcalendar/themes/breezy'),
    pulse: () => import('fullcalendar/themes/pulse'),
  },
}


// each package's own, which match its plugins' class names whether the package was built for
// development (readable class names) or production (hashed)
const stylesheets = import.meta.glob<string>(
  ['../../{react,preact,vue3,vanilla}/dist/themes/*/{theme,palette}.css', '../../{react,preact,vue3,vanilla}/dist/themes/*/palettes/*.css'],
  { query: '?inline', import: 'default', eager: true },
)

// Angular renders the stock themes from fullcalendar, which it re-exports
const PACKAGE_DIRS: Record<Framework, string> = { react: 'react', preact: 'preact', vue3: 'vue3', vanilla: 'vanilla', angular: 'vanilla' }


export async function getStockPlugin(framework: Framework, theme: string): Promise<object> {
  return (await STOCK_PLUGINS[framework === 'angular' ? 'vanilla' : framework][theme]()).default
}

export function getStockThemeCss(framework: Framework, theme: string): string {
  return getStylesheet(`../../${PACKAGE_DIRS[framework]}/dist/themes/${theme}/theme.css`)
}

// the theme's default palette when none is given
export function getStockPaletteCss(framework: Framework, theme: string, palette = palettes[theme as ThemeName].defaultPalette): string {
  return getStylesheet(`../../${PACKAGE_DIRS[framework]}/dist/themes/${theme}/${palette ? `palettes/${palette}` : 'palette'}.css`)
}

function getStylesheet(path: string): string {
  const text = stylesheets[path]
  if (text === undefined) {
    throw new Error(`No stock stylesheet ${path}`)
  }
  return text
}
