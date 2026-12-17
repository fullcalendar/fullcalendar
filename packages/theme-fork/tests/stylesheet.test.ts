/*
theme.css is compiled by hand, so a fork's stylesheet is checked against its code: every class the code
uses has a rule, and every rule the stylesheet keeps selects a class the code uses. The stylesheet's
classes are read by Lightning CSS, as a CSS module, so its escapes are read independently of the
build's own (src/prepare/css.ts), and the names are the keys a bundler gives the code.
*/
import { parse } from '@babel/parser'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { type Node, walk } from '../src/prepare/ast.ts'
import { isClassName } from '../src/templates/class-name.generated.ts'
import { parseCss } from '../src/prepare/css.ts'
import { comboName, fork, getCombos, getMarkupClassWords, splitFile } from './lib.ts'

describe('a css fork\'s classes and its theme.css', () => {
  for (const combo of getCombos({ styling: 'css' })) {
    it(comboName(combo), () => {
      const prefix = `fc-${combo.theme}-`
      const result = fork(combo)
      const stylesheetClasses = getStylesheetClasses(result.files['theme.css'])
      const used = new Set<string>()

      for (const [name, text] of Object.entries(result.files)) {
        if (!name.endsWith('.css')) {
          for (const word of getWords(text, name)) {
            if (word.startsWith(prefix)) {
              used.add(word)
              expect(stylesheetClasses, `${name}: ${word} has no rule`).toContain(word)
            } else {
              expect(isClassName(word), `${name}: ${word} has no prefix`).toBe(false)
            }
          }
        }
      }

      for (const className of stylesheetClasses) {
        expect(used, `theme.css has a rule for ${className}, which nothing uses`).toContain(className)
      }
    })
  }

  it('takes a custom prefix', () => {
    const result = fork({ framework: 'react', theme: 'classic', styling: 'css', scheduler: true, typescript: true }, { prefix: 'cal-' })
    expect(result.files['EventCalendar.tsx']).toContain('\'cal-border cal-border-(--fc-classic-border)\'')
    expect(result.files['theme.css']).toContain('.cal-hover\\:bg-\\(--fc-classic-muted\\):hover')
    expect(result.files['theme.css']).not.toMatch(/\.fc-classic-/)
  })
})

describe('a css-modules fork\'s lookups and its theme.module.css', () => {
  for (const combo of getCombos({ styling: 'css-modules' })) {
    it(comboName(combo), () => {
      const result = fork(combo)
      const css = result.files['theme.module.css']
      const stylesheetClasses = getStylesheetClasses(css)
      const used = new Set<string>()

      // names a bundler's camel-casing leaves as they are (css-loader 7's default for a default export)
      for (const className of stylesheetClasses) {
        expect(className, 'a module name camel-casing would change').toMatch(CAMEL_CASE_STABLE)
      }
      // one name per class: as many as the css fork's classes
      const cssFork = fork({ ...combo, styling: 'css' })
      expect(stylesheetClasses.size, 'two classes with the same name').toBe(getStylesheetClasses(cssFork.files['theme.css']).size)

      for (const [name, text] of Object.entries(result.files)) {
        if (!name.endsWith('.css')) {
          expect(text, `${name}: a lookup in brackets`).not.toMatch(/\bstyles\[/)
          for (const [, className] of text.matchAll(/\bstyles\.([\w$]+)/g)) {
            used.add(className)
            expect(stylesheetClasses, `${name}: styles.${className} has no rule`).toContain(className)
          }
          for (const word of getWords(text, name)) {
            expect(isClassName(word), `${name}: ${word} is still a string`).toBe(false)
          }
        }
      }

      for (const className of stylesheetClasses) {
        expect(used, `theme.module.css has a rule for ${className}, which nothing uses`).toContain(className)
      }

      // CSS modules in some bundlers (Next.js) take only rules with a class, so the rest move out
      for (const node of parseCss(css)) {
        if (node.kind === 'rule') {
          expect(node.selectors.join(','), 'a rule without a class').toMatch(/\.-?[a-zA-Z_\\]/)
        }
      }
    })
  }

  it('moves Classic\'s size variables into palette.css', () => {
    const result = fork({ framework: 'react', theme: 'classic', styling: 'css-modules', scheduler: true, typescript: true })
    expect(result.files['theme.module.css']).not.toContain(':where(:root)')
    expect(result.files['palette.css']).toContain(':where(:root) {\n  /* toolbar */')
    expect(result.files['palette.css']).toContain('Classic\'s sizes and shapes')
  })
})

/*
Every class a stylesheet selects, unescaped, including those inside :where(): the keys of its CSS
module, as Lightning CSS compiles it (through Tailwind's copy, so the package needs no dependency)
*/
function getStylesheetClasses(css: string): Set<string> {
  const { exports } = lightningCss.transform({ filename: 'theme.module.css', code: Buffer.from(css), cssModules: true })
  return new Set(Object.keys(exports!))
}

// letters and digits, from a lowercase letter, and no lowercase letter right after a digit
const CAMEL_CASE_STABLE = /^[a-z](?:[A-Za-z]|\d+(?![a-z]))*$/

const lightningCss: {
  transform(options: { filename: string, code: Uint8Array, cssModules: boolean }): { exports: Record<string, unknown> | void }
} = createRequire(createRequire(import.meta.url).resolve('@tailwindcss/node'))('lightningcss')

/*
The words of a file's strings and of its markup's class attributes, bound ones' strings included
*/
function getWords(text: string, fileName: string): string[] {
  const { scripts, markup } = splitFile(fileName, text)
  return [
    ...scripts.flatMap((script) => getStringWords(script.code, script.typescript)),
    ...getMarkupClassWords(markup),
  ]
}

/*
The words of every string in a file's code, the way the build splits them
*/
function getStringWords(code: string, typescript: boolean): string[] {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: typescript ? ['typescript', 'jsx', 'decorators-legacy'] : ['jsx'],
  }).program as unknown as Node
  const words: string[] = []

  walk(ast, {
    enter(node) {
      if (node.type === 'ImportDeclaration' || node.type === 'TSLiteralType') {
        return false // not code the class transform looks in, ex: DayHeaderInfo['textParts']
      }
      if (node.type === 'Decorator') {
        return false // an Angular component's own names, ex: @ViewChild('themeDayHeader')
      }
      if (node.type === 'StringLiteral') {
        words.push(...node.value.split(' '))
      } else if (node.type === 'TemplateElement') {
        words.push(...node.value.cooked.split(' '))
      }
    },
  })

  return words.filter(Boolean)
}
