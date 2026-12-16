/*
The forks the rendering checks render, in three sizes:
- `smoke`, in CI: one view per framework plus forwarding, palette and markup checks
- `classic`: Classic, in every framework and styling it takes, plus Classic's
  JavaScript, standard-only and dark-mode forks, and Classic's palette
- `full`, to verify a changed theme or fork: the same for every theme and palette
Read in Node by the global setup, which writes the forks, and in the browser by the tests.
*/
import { type ColorScheme, type Styling, type ThemeName, COLOR_SCHEMES, THEME_NAMES } from '../src/core/types.ts'
import { palettes } from '../src/templates/palettes.generated.ts'

export type RenderSize = 'smoke' | 'classic' | 'full'

export type Framework = 'react' | 'preact' | 'vanilla' | 'vue3' | 'angular'

export const FRAMEWORKS: Framework[] = ['react', 'preact', 'vanilla', 'vue3', 'angular']

export const STYLINGS: Record<Framework, Styling[]> = {
  react: ['css', 'css-modules', 'tailwind'],
  preact: ['css', 'css-modules', 'tailwind'],
  vanilla: ['css', 'css-modules', 'tailwind'],
  vue3: ['css', 'css-modules', 'tailwind'],
  angular: ['css', 'tailwind'], // no CSS modules, and no JavaScript
}

// each theme's palettes, its default first. Classic's one is unnamed, ''
function getPalettes(theme: ThemeName): string[] {
  const { defaultPalette } = palettes[theme]
  return [defaultPalette, ...Object.keys(palettes[theme].palettes).filter((name) => name !== defaultPalette)]
}

/*
The names the `class` and `attr` techniques are forked with: not the defaults, so a default that
leaked in where the option should be would show
*/
export const DARK_CLASS = 'night'
export const DARK_ATTR = 'data-mode'

/*
One fork, rendered next to the stock theme. `kind` says what it checks:
- `full`: the Scheduler component (or module) in every view
- `js`: the same, forked with --js
- `standard`: the EventCalendar of a --no-scheduler fork, in the standard views, with the scheduler's
  plugins not loaded
- `dark`: a fork with the color scheme technique `colorScheme`, rendered in dark mode
- `markup`: not compared, only for the checks that the app's slots and templates replace a Vue or
  Angular fork's content markup, on Monarch, which has the most of it (the full size compares it)
*/
export interface RenderCase {
  id: string // the fork's directory in .forks/
  kind: 'full' | 'js' | 'standard' | 'dark' | 'markup'
  framework: Framework
  theme: ThemeName
  styling: Styling
  typescript: boolean
  scheduler: boolean
  colorScheme: ColorScheme
}

export function getRenderCases(size: RenderSize): RenderCase[] {
  const themes = size === 'full' ? THEME_NAMES : THEME_NAMES.slice(0, 1)
  const cases: RenderCase[] = []
  const add = (kind: RenderCase['kind'], framework: Framework, theme: ThemeName, styling: Styling, colorScheme: ColorScheme = 'prop') => {
    const suffix = kind === 'full' || kind === 'markup' ? '' : kind === 'dark' ? `-dark-${colorScheme}` : `-${kind}`
    cases.push({
      id: `${framework}-${theme}-${styling}${suffix}`,
      kind,
      framework,
      theme,
      styling,
      typescript: kind !== 'js',
      scheduler: kind !== 'standard',
      colorScheme,
    })
  }
  for (const theme of themes) {
    for (const framework of FRAMEWORKS) {
      for (const styling of STYLINGS[framework]) {
        add('full', framework, theme, styling)
      }
      if (framework !== 'angular') {
        add('js', framework, theme, 'css')
      }
      add('standard', framework, theme, 'css')
    }
    // palettes are the same in every framework: one is enough to see dark mode apply
    for (const colorScheme of COLOR_SCHEMES) {
      add('dark', 'react', theme, 'css', colorScheme)
    }
  }
  if (!themes.includes('monarch')) {
    add('markup', 'vue3', 'monarch', 'css')
    add('markup', 'angular', 'monarch', 'css')
  }
  if (size === 'smoke') {
    // Keep Monarch for the Vue and Angular template checks.
    return cases.filter(({ framework, kind, styling }) => {
      if (kind === 'markup') {
        return true
      }
      if (framework === 'angular') {
        return kind === 'standard'
      }
      return kind === 'full' && styling === (framework === 'vue3' ? 'css-modules' : 'css')
    })
  }
  return cases
}

/*
A palette-only fork of one palette with one technique, whose variables are compared with the stock
palette's, in light mode, dark mode and print
*/
export interface PaletteCase {
  id: string
  theme: ThemeName
  palette: string // '' for Classic's
  colorScheme: ColorScheme
}

export function getPaletteCases(size: RenderSize): PaletteCase[] {
  const themes = size === 'full' ? THEME_NAMES : THEME_NAMES.slice(0, 1)
  return themes.flatMap((theme) => getPalettes(theme).flatMap((palette) => COLOR_SCHEMES.map((colorScheme) => ({
    id: `palette-${theme}${palette ? `-${palette}` : ''}-${colorScheme}`,
    theme,
    palette,
    colorScheme,
  }))))
}

export const FULL_VIEWS = [
  'dayGridMonth',
  'timeGridWeek',
  'listWeek',
  'multiMonthYear',
  'resourceTimelineWeek',
  'resourceTimeGridDay',
]

export const STANDARD_VIEWS = ['dayGridMonth', 'timeGridWeek', 'listWeek', 'multiMonthYear']

export const DARK_VIEWS = ['dayGridMonth', 'resourceTimelineWeek']

export function getViews(renderCase: RenderCase, size: RenderSize): string[] {
  if (renderCase.kind === 'markup') {
    return []
  }
  if (size === 'smoke') {
    return [renderCase.framework === 'react' ? 'resourceTimelineWeek' : 'dayGridMonth']
  }
  return renderCase.kind === 'standard' ? STANDARD_VIEWS : renderCase.kind === 'dark' ? DARK_VIEWS : FULL_VIEWS
}

/*
The Monarch css fork the slot and template checks use (Vue, Angular)
*/
export function getMarkupCase(cases: RenderCase[], framework: Framework): RenderCase {
  return cases.find((renderCase) => renderCase.framework === framework && renderCase.theme === 'monarch' &&
    renderCase.styling === 'css' && (renderCase.kind === 'full' || renderCase.kind === 'markup'))!
}

/*
An MUI fork, rendered next to the stock MUI component it replaces (mui.test.tsx). `full` and `js`
compare the EventCalendar in the standard views and the Scheduler in place of ResourceTimeline and
ResourceTimeGrid; `standard`, the EventCalendar of a --no-scheduler fork
*/
export interface MuiCase {
  id: string
  kind: 'full' | 'js' | 'standard'
  theme: ThemeName
  styling: Styling
  typescript: boolean
  scheduler: boolean
}

export const MUI_STYLINGS: Styling[] = ['css', 'css-modules', 'tailwind']

export function getMuiCases(size: RenderSize): MuiCase[] {
  const themes = size === 'full' ? THEME_NAMES : THEME_NAMES.slice(0, 1)
  const cases: MuiCase[] = []
  const add = (kind: MuiCase['kind'], theme: ThemeName, styling: Styling) => {
    cases.push({
      id: `mui-${theme}-${styling}${kind === 'full' ? '' : `-${kind}`}`,
      kind,
      theme,
      styling,
      typescript: kind !== 'js',
      scheduler: kind !== 'standard',
    })
  }
  for (const theme of themes) {
    for (const styling of MUI_STYLINGS) {
      add('full', theme, styling)
    }
    add('js', theme, 'css')
    add('standard', theme, 'css')
  }
  if (size === 'smoke') {
    return cases.filter((item) => item.kind === 'full' && item.styling === 'tailwind')
  }
  return cases
}
