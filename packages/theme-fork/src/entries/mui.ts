/*
@fullcalendar/theme-fork/mui: forks an MUI theme of @fullcalendar/mui into React components that use MUI
*/
import { muiAdapter } from '../frameworks/mui.ts'
import { muiThemes } from '../templates/mui-themes.generated.ts'
import { generateThemeFork } from '../core/generate.ts'
import type { ComponentAdapter } from '../core/framework.ts'
import { type ThemeListing, bindTemplates } from './bind.ts'
import type { ForkResult, ForkTemplates, MuiForkOptions } from '../core/types.ts'

export type * from '../core/types.ts'
export type { ThemeListing } from './bind.ts'
export { ThemeForkError } from '../core/types.ts'

const entry = bindTemplates(muiAdapter, muiThemes, generateThemeFork)

export const templates: ForkTemplates<ComponentAdapter> = entry.templates
export const forkTheme: (options: MuiForkOptions) => ForkResult = entry.forkTheme
export const listThemes: () => ThemeListing = entry.listThemes
