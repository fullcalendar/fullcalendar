import type { NormalizedOptions } from './options.ts'
import type { ForkComponent, ThemeName, ThemeTemplate, Styling, WiringInstructions } from './types.ts'

/*
What a framework's entry point tells the generator, in two layers:
- FrameworkAdapter: its package and what it can fork, which the options, the CLI and --list read. The
  Web Component's is no more, since it forks palettes only (generate-palette.ts)
- ComponentAdapter: and how the app wires in the fork's files (generate.ts). The files themselves are
  the build's (fork-file.ts): each framework's writer (src/prepare/writers/) makes them from the stock
  theme, or for MUI, whose themes are component files already, they're those files
*/
export interface FrameworkAdapter {
  name: string // 'react', 'preact', 'vanilla', ...
  packageName: string // ex: '@fullcalendar/react', or 'fullcalendar'. The CLI is `npx <packageName>`

  // The styling methods it can fork with. Empty for a framework that only forks palettes
  stylings: Styling[]

  // Angular: always TypeScript
  typescriptOnly?: boolean

  // MUI: the theme has no palettes or dark-mode selector to choose: its colors come from the app's
  // MUI theme
  noPalettes?: boolean

  // Where an app loads the stock stylesheets, when it isn't with imports in its code. Angular: its
  // global stylesheet, src/styles.css, or else angular.json's `styles`
  stockStylesheetsIn?: string

  // The stock theme's modules, for the wiring steps. Default: the package's themes/ (stock-imports.ts)
  getStockImports?(theme: ThemeName, palettes: string[]): StockImports
}

export interface ComponentAdapter extends FrameworkAdapter {
  // What the app imports in place of the stock theme
  getComponents(options: NormalizedOptions): ForkComponent[]

  // The wiring step that says what the app renders, or passes in `plugins`, in place of the stock
  // theme, from getComponents()'s list
  getRenderStep(components: ForkComponent[], out: string): string

  // Vue and Angular: the components load their stylesheets themselves, so the app imports none
  stylesInComponent?: boolean

  // The wiring step after the render step that moves the app's own content markup into the fork, for
  // a framework whose components take none from the app (Vue's slots, Angular's templates)
  getContentStep?(components: ForkComponent[], out: string): string

  // All the wiring, for a framework whose forks wire in another way than a stock theme's (MUI's).
  // Default: generate.ts's
  getInstructions?(theme: ThemeTemplate, options: NormalizedOptions, fileNames: string[]): WiringInstructions
}

/*
The stock theme's modules, as an app imports them, for the wiring steps
*/
export interface StockImports {
  theme: string // the theme's plugin, or MUI's EventCalendar
  themeCss: string
  palettes: string[] // one per palette of the theme, ex: .../palettes/indigo.css. None for MUI
  skeleton: string
}

