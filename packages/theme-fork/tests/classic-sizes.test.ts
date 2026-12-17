/*
Classic's Tailwind forks turn its size variables into plain utilities with CLASSIC_SIZES_TO_PLAIN.
theming/'s Tailwind fork templates are compiled by hand from its plain-CSS ones with the same table,
so running it over the plain-CSS templates, through the fork's own Tailwind transform, must give the
Tailwind ones.
*/
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CLASSIC_SIZES_TO_PLAIN } from '../src/prepare/classic-sizes.ts'
import { EditableCode } from '../src/core/edits.ts'
import { parseModule } from '../src/prepare/ast.ts'
import { findClassStrings } from '../src/prepare/class-strings.ts'
import { getTailwindEdits } from '../src/prepare/tailwind.ts'
import { comboName, fork, getCombos } from './lib.ts'

const compiledDir = new URL('../../../../theming/ui-default-react-tailwind/src/theme-classic/_compiled/', import.meta.url)
const themeCss = readFileSync(new URL('../../preact/src/themes/classic/theme.css', import.meta.url), 'utf8')
const sizeVars = new Set(themeCss.match(/^:where\(:root\) \{([^}]*)\}/m)![1].match(/--fc-classic-[a-z-]+/g))

describe('Classic\'s size table', () => {
  for (const name of ['event-calendar', 'scheduler']) {
    it(`agrees with theming/'s ${name}-simple-tailwind.tsx`, () => {
      const plainCss = readFileSync(new URL(`${name}-simple.tsx`, compiledDir), 'utf8')
      const tailwind = readFileSync(new URL(`${name}-simple-tailwind.tsx`, compiledDir), 'utf8')
      const ast = parseModule(plainCss, true)
      const { edits } = getTailwindEdits(plainCss, ast, findClassStrings(plainCss, ast), {
        dropResets: false, // theming/'s Tailwind templates keep them
        replacements: CLASSIC_SIZES_TO_PLAIN,
      })
      const s = new EditableCode(plainCss)
      s.apply(edits)
      expect(collapse(s.toString())).toBe(collapse(tailwind))
    })
  }

  for (const combo of getCombos({ theme: 'classic', styling: 'tailwind' })) {
    it(`leaves no size variable in ${comboName(combo)}`, () => {
      for (const [fileName, text] of Object.entries(fork(combo).files)) {
        for (const varName of text.match(/--fc-classic-[a-z-]+/g) || []) {
          expect(sizeVars.has(varName), `${fileName}: ${varName}`).toBe(false)
        }
      }
    })
  }
})

function collapse(code: string): string {
  return code.replace(/\s+/g, ' ')
}
