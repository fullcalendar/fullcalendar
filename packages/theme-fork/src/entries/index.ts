/*
@fullcalendar/theme-fork: the generator alone, without any framework's templates. Each framework's entry
point (`/react`, `/preact`, `/vanilla`, ...) binds its own, and is what callers normally import.
*/
export { generateThemeFork } from '../core/generate.ts'
export { generatePaletteFork } from '../core/generate-palette.ts'
export type { ComponentAdapter, FrameworkAdapter, StockImports } from '../core/framework.ts'
export type { ForkFile, ThemeStylesheet } from '../core/fork-file.ts'
export type { NormalizedOptions } from '../core/options.ts'
export type * from '../core/types.ts'
export { ThemeForkError, THEME_NAMES, STYLINGS, COLOR_SCHEMES } from '../core/types.ts'
