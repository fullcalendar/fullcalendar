/*
@fullcalendar/theme-fork/web-component: forks a stock theme's palette for the Web Component. A full
fork is refused (UNSUPPORTED_VARIANT) until the Web Component has a public way to add CSS to its
shadow root (FORK-CLI.md, "Decided")
*/
import { webComponentAdapter } from '../frameworks/web-component.ts'
import { generatePaletteFork } from '../core/generate-palette.ts'
import { type ThemeListing, bindTemplates } from './bind.ts'
import { getPaletteThemes } from './palette-themes.ts'
import type { ForkResult, ForkTemplates, WebComponentForkOptions } from '../core/types.ts'

export type * from '../core/types.ts'
export type { WebComponentForkOptions as ForkOptions } from '../core/types.ts'
export type { ThemeListing } from './bind.ts'
export { ThemeForkError } from '../core/types.ts'

const entry = bindTemplates(webComponentAdapter, getPaletteThemes(), generatePaletteFork)

export const templates: ForkTemplates = entry.templates
export const forkTheme: (options: WebComponentForkOptions) => ForkResult = entry.forkTheme
export const listThemes: () => ThemeListing = entry.listThemes
