/*
@fullcalendar/theme-fork/vanilla: forks a stock theme into plugin modules for the `fullcalendar` package
*/
import { vanillaAdapter } from '../frameworks/vanilla.ts'
import { forkFiles } from '../templates/vanilla-files.generated.ts'
import { generateThemeFork } from '../core/generate.ts'
import type { ComponentAdapter } from '../core/framework.ts'
import { type ThemeListing, bindTemplates } from './bind.ts'
import { getStockThemes } from './stock-themes.ts'
import type { ForkOptions, ForkResult, ForkTemplates } from '../core/types.ts'

export type * from '../core/types.ts'
export type { ThemeListing } from './bind.ts'
export { ThemeForkError } from '../core/types.ts'

const entry = bindTemplates(vanillaAdapter, getStockThemes(forkFiles), generateThemeFork)

export const templates: ForkTemplates<ComponentAdapter> = entry.templates
export const forkTheme: (options: ForkOptions) => ForkResult = entry.forkTheme
export const listThemes: () => ThemeListing = entry.listThemes
