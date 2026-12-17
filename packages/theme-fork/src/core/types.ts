import type { ForkFile, ThemeStylesheet } from './fork-file.ts'
import type { FrameworkAdapter } from './framework.ts'

export type ThemeName = 'classic' | 'monarch' | 'forma' | 'breezy' | 'pulse'

export const THEME_NAMES: ThemeName[] = ['classic', 'monarch', 'forma', 'breezy', 'pulse']

export type Styling = 'tailwind' | 'css' | 'css-modules'

export const STYLINGS: Styling[] = ['tailwind', 'css', 'css-modules']

/*
How the app switches to dark mode, which decides the selector of palette.css's dark block:
- prop: `[data-color-scheme=dark]`, which the `colorScheme` option sets (the stock theme's)
- class: `.<darkClass>`
- attr: `[<darkAttr>=dark]`
- media: `@media screen and (prefers-color-scheme: dark)`
*/
export type ColorScheme = 'prop' | 'class' | 'attr' | 'media'

export const COLOR_SCHEMES: ColorScheme[] = ['prop', 'class', 'attr', 'media']

/*
One stock theme, as a framework forks it: its fork's files and stylesheet, as the build wrote them
from the stock theme (fork-file.ts), and its palettes. `files` and `stylesheet` are null for a
framework that forks palettes only.
*/
export interface ThemeTemplate {
  files: ForkFile[] | null
  stylesheet: ThemeStylesheet | null
  palettes: Record<string, string> // palette name to palette.css. Classic's one palette is ''. None for MUI
  defaultPalette: string // '' for Classic and MUI
  stock?: MuiStockComponent[] // MUI only
}

/*
A stock MUI component, for the wiring steps: what it included that the fork's component leaves to the
app. An MUI fork's EventCalendar and Scheduler are the stock components' NoPlugins versions, internal to
@fullcalendar/mui, so the stock EventCalendar, ResourceTimeline and ResourceTimeGrid, which only add
their plugins and default views, aren't forked (theming/PIPELINE.md, "MUI's layers")
*/
export interface MuiStockComponent {
  name: string // ex: 'ResourceTimeline'
  fork: string // the fork's component that takes its place: 'EventCalendar' or 'Scheduler'
  plugins: string[] // the modules of the plugins it includes, ex: '@fullcalendar/react/daygrid'
  availableViews: string[] // its default
  navLinks: [string, string] // the views its day and week nav links go to
}

/*
Everything one framework's entry point binds: the framework's adapter (its file names, imports and
component skeletons), the version of the packages the templates come from, and each theme's sources.
*/
export interface ForkTemplates<Adapter extends FrameworkAdapter = FrameworkAdapter> {
  framework: Adapter
  version: string
  themes: Partial<Record<ThemeName, ThemeTemplate>>
}

export interface ForkOptions {
  theme: ThemeName

  // Required for standard forks. Web Component and MUI have their own options below.
  colorScheme: ColorScheme
  darkClass?: string // required with colorScheme 'class', ex: 'dark'
  darkAttr?: string // required with colorScheme 'attr', ex: 'data-theme'

  palette?: string // defaults to the theme's default palette. Not allowed for Classic
  paletteOnly?: boolean // write palette.css alone. Ignores styling, typescript and scheduler

  styling?: Styling // required unless paletteOnly
  typescript?: boolean // default true
  scheduler?: boolean // default true: also write the Scheduler component
  prefix?: string // only for a full css fork. Default `fc-<theme>-`

  // Where the CLI writes the fork, as the user typed it. Only for the provenance header and the
  // printed wiring steps. Default '.'
  outDir?: string
}

/*
An MUI fork's options (@fullcalendar/theme-fork/mui): the same without the palette and dark-mode ones,
since an MUI fork's colors come from the app's MUI theme
*/
export type MuiForkOptions = Omit<ForkOptions, 'colorScheme' | 'darkClass' | 'darkAttr' | 'palette' | 'paletteOnly'>

// The page palette sees the Web Component's host. It defaults to [data-color-scheme=dark].
export type WebComponentForkOptions = Pick<ForkOptions, 'theme' | 'palette' | 'outDir'> & {
  paletteOnly: true
} & (
  | { colorScheme?: 'attr', darkAttr?: string, darkClass?: never }
  | { colorScheme: 'class', darkClass: string, darkAttr?: never }
  | { colorScheme: 'media', darkClass?: never, darkAttr?: never }
)

// what the generator takes, for any framework
export type AnyForkOptions = ForkOptions | MuiForkOptions | WebComponentForkOptions

export interface ForkResult {
  // file name, relative to the fork's directory, to file contents
  files: Record<string, string>
  // the CLI command that writes the same files, ex: `npx @fullcalendar/react theme-fork classic
  // --out src/calendar-theme --styling css --color-scheme prop --ts --scheduler`, as each file's
  // provenance header has it
  command: string
  instructions: WiringInstructions
  warnings: string[]
}

/*
How to wire the fork into the app. Every path in `addImports` and
`components` is relative to the fork's directory, since only the caller knows where the app's files
are. `steps` says the same in sentences, for printing.
*/
export interface WiringInstructions {
  removeImports: string[]
  keepImports: string[]
  addImports: string[]
  // What the app renders or loads in place of the stock theme. React and Preact: the component to
  // render, then the one it builds on. Vanilla: the plugins to pass, in order. MUI: each stock
  // component with the fork's that replaces it
  components: ForkComponent[]
  steps: string[]
}

/*
One thing the app swaps for the fork's. The CLI's --json reports the same, with `file` from where it
ran rather than from the fork's directory (FORK-CLI.md, section 7)
*/
export interface ForkComponent {
  from: string // what the app used: 'FullCalendar', `themePlugin` (the stock theme's plugin, as the docs name it) for vanilla, or 'ResourceTimeline' for MUI
  to: string // the fork's, ex: 'EventCalendar', or `eventCalendarTheme` for vanilla's plugin modules
  file: string // where it is, ex: 'EventCalendar.tsx'
  importKind: 'named' | 'default'
}

/*
INPUT_MISSING means a required option was omitted. INVALID_INPUT means a value is unknown or
malformed. UNSUPPORTED_VARIANT means the requested combination isn't available.
*/
export type ThemeForkErrorCode =
  | 'INVALID_INPUT'
  | 'UNSUPPORTED_VARIANT'
  | 'INPUT_MISSING'

export class ThemeForkError extends Error {
  code: ThemeForkErrorCode

  constructor(code: ThemeForkErrorCode, message: string) {
    super(message)
    this.name = 'ThemeForkError'
    this.code = code
  }
}
