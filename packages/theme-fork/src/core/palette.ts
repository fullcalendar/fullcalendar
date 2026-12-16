import { type ColorScheme, ThemeForkError } from './types.ts'

const STOCK_DARK_BLOCK = /@media not print \{(\s*)\[data-color-scheme=dark\] \{/g

/*
Rewrites the selector of a stock palette's dark block for the app's way of switching to dark mode,
as the demos page did (fullcalendar-site's palette-css.ts). Every stock palette has one dark block,
`@media not print { [data-color-scheme=dark] { … } }`.
*/
export function transformPalette(
  css: string,
  colorScheme: ColorScheme,
  darkClass?: string,
  darkAttr?: string,
): string {
  const count = css.match(STOCK_DARK_BLOCK)?.length || 0
  if (count !== 1) {
    throw new Error(`Expected one dark block in the palette, found ${count}`)
  }

  switch (colorScheme) {
    case 'prop':
      return css
    case 'class':
      return css.replace(STOCK_DARK_BLOCK, `@media not print {$1.${darkClass} {`)
    case 'attr':
      return css.replace(STOCK_DARK_BLOCK, `@media not print {$1[${darkAttr}=dark] {`)
    case 'media':
      // `screen` keeps print light, as `not print` does in the stock block. FORK-CLI.md's
      // `(prefers-color-scheme: dark) and (not print)` is invalid, so it never matches
      return css.replace(STOCK_DARK_BLOCK, '@media screen and (prefers-color-scheme: dark) {$1:root {')
  }
  throw new ThemeForkError('INVALID_INPUT', `Unknown color scheme: ${colorScheme}`)
}

/*
The selector the dark block gets, for the wiring steps
*/
export function describeDarkSelector(
  colorScheme: ColorScheme,
  darkClass?: string,
  darkAttr?: string,
  target = 'an ancestor, such as <html>',
): string {
  switch (colorScheme) {
    case 'prop':
      return 'the `colorScheme` option, which sets `data-color-scheme="dark"`'
    case 'class':
      return `a \`${darkClass}\` class on ${target}`
    case 'attr':
      return `a \`${darkAttr}="dark"\` attribute on ${target}`
    case 'media':
      return 'the operating system\'s setting (`prefers-color-scheme`)'
  }
}
