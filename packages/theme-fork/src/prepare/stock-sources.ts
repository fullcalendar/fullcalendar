import type { ThemeName } from '../core/types.ts'
import { CLASSIC_SIZES_TO_PLAIN } from './classic-sizes.ts'
import { typeContentParams } from './content-types.ts'
import { prepareThemeSource } from './index.ts'
import { jsxToH } from './jsx-to-h.ts'
import type { ThemeSource } from './theme-source.ts'
import { angularWriter } from './writers/angular.ts'
import { preactWriter, reactWriter } from './writers/jsx.ts'
import { vanillaWriter } from './writers/vanilla.ts'
import { vueWriter } from './writers/vue.ts'

export const WRITERS = {
  react: reactWriter,
  preact: preactWriter,
  vanilla: vanillaWriter,
  vue3: vueWriter,
  angular: angularWriter,
}

export type WriterName = keyof typeof WRITERS

/*
A stock theme's source, as each framework's writer takes it: its index.tsx (with its JSX as h() calls,
and its content callbacks' parameters typed, for vanilla: jsx-to-h.ts, content-types.ts), and for Vue
and Angular its hand-written content markup (content.vue, content.angular.html, beside it), and the
helpers that markup reads, in content.vue's script for both. `readFile` gives a file of the theme's
folder by name
*/
export function prepareStockSources(theme: ThemeName, readFile: (fileName: string) => string): Record<WriterName, ThemeSource> {
  const source = readFile('index.tsx')
  const tailwind = {
    dropResets: true, // Tailwind's Preflight does what they do
    replacements: theme === 'classic' ? CLASSIC_SIZES_TO_PLAIN : [],
  }
  const vueContent = readFile('content.vue')
  const jsxSource = prepareThemeSource(source, { jsx: true, tailwind, javascript: true })
  return {
    react: jsxSource,
    preact: jsxSource,
    vanilla: prepareThemeSource(typeContentParams(jsxToH(source)), { jsx: false, tailwind, javascript: true }),
    vue3: prepareThemeSource(source, {
      jsx: true,
      tailwind,
      javascript: true,
      fragment: { text: vueContent, kind: 'vue' },
    }),
    angular: prepareThemeSource(source, {
      jsx: true,
      tailwind,
      javascript: false, // Angular forks are TypeScript
      fragment: { text: readFile('content.angular.html'), kind: 'angular', scriptText: vueContent },
    }),
  }
}

