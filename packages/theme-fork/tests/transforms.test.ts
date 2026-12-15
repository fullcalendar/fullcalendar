/*
The transforms' edge cases, on small inputs the stock themes don't (yet) have
*/
import { describe, expect, it } from 'vitest'
import { toLookup } from '../src/core/class-tokens.ts'
import { EditableCode } from '../src/core/edits.ts'
import { buildModuleNames } from '../src/core/module-names.ts'
import { assembleFork } from '../src/prepare/assemble.ts'
import { type ClassTransform, transformClassStrings, transformMarkupClasses } from '../src/prepare/class-transforms.ts'
import { rewriteCss } from '../src/prepare/css.ts'
import { prepareThemeSource } from '../src/prepare/index.ts'
import { reactWriter } from '../src/prepare/writers/jsx.ts'
import { parseModule } from '../src/prepare/ast.ts'
import { findClassStrings } from '../src/prepare/class-strings.ts'
import { jsxToH } from '../src/prepare/jsx-to-h.ts'
import { RecordingCode } from '../src/prepare/recording.ts'
import { stripTypes } from '../src/prepare/strip-types.ts'
import { getTailwindEdits } from '../src/prepare/tailwind.ts'

const tailwind: ClassTransform = { kind: 'tailwind', dropResets: true, replacements: [] }
const modules: ClassTransform = { kind: 'module', getName: (name) => buildModuleNames([name], 'x').get(name)!, stylesVar: 'styles' }

/*
A class transform as a fork makes it: the build finds the strings, and works out the Tailwind edits,
which the generator replays
*/
function transform(code: string, classTransform: ClassTransform): string {
  return transformWithWarnings(code, classTransform).code
}

function transformWithWarnings(code: string, classTransform: ClassTransform): { code: string, warnings: string[] } {
  const ast = parseModule(code, true)
  const strings = findClassStrings(code, ast)
  const s = new EditableCode(code)
  let warnings: string[] = []
  if (classTransform.kind === 'tailwind') {
    const result = getTailwindEdits(code, ast, strings, classTransform)
    s.apply(result.edits)
    warnings = result.warnings
  } else {
    transformClassStrings(strings.map((found) => found.string), s, classTransform)
  }
  return { code: s.toString(), warnings }
}

describe('the Tailwind transform', () => {
  it('drops an argument it empties, with its line', () => {
    expect(transform('f(joinClassNames(\n  \'flex\',\n  a && \'root-reset\',\n))', tailwind))
      .toBe('f(joinClassNames(\n  \'flex\',\n))')
  })

  it('keeps the branch of a ternary it half-empties', () => {
    expect(transform('x = a ? \'flex\' : \'root-reset\'', tailwind)).toBe('x = a && \'flex\'')
    expect(transform('x = a ? \'root-reset\' : \'flex\'', tailwind)).toBe('x = !a && \'flex\'')
    expect(transform('x = a || b ? \'flex\' : \'root-reset\'', tailwind)).toBe('x = (a || b) && \'flex\'')
  })

  it('keeps a nested ternary whole', () => {
    expect(transform('x = a ? (b ? \'flex\' : \'p-2\') : \'root-reset\'', tailwind))
      .toBe('x = a && (b ? \'flex\' : \'p-2\')')
    expect(transform('x = a ? b ? \'flex\' : \'p-2\' : \'root-reset\'', tailwind))
      .toBe('x = a && (b ? \'flex\' : \'p-2\')')
  })

  it('leaves a template literal its expression when it empties the text', () => {
    expect(transform('x = `${a} button-reset`', tailwind)).toBe('x = a')
    expect(transform('x = `${a} root-reset ${b}`', tailwind)).toBe('x = `${a} ${b}`')
  })

  it('leaves an emptied argument of another function as an empty string, with a warning', () => {
    const result = transformWithWarnings('x = helper(\'root-reset\', b)', tailwind)
    expect(result.code).toBe('x = helper(\'\', b)')
    expect(result.warnings.length).toBe(1)
  })
})

describe('the CSS-module transform', () => {
  it('splices lookups into joinClassNames()', () => {
    expect(transform('joinClassNames(\'flex p-2\', a)', modules)).toBe('joinClassNames(styles.flex, styles.p2, a)')
  })

  it('wraps a JSX attribute in braces', () => {
    expect(transform('x = <div className="flex p-2" />', modules)).toBe('x = <div className={joinClassNames(styles.flex, styles.p2)} />')
  })

  it('reads a class by its name, and a name that isn\'t an identifier in brackets, escaped', () => {
    expect(transform('x = "bg-[url(\'a.png\')] flex"', modules)).toBe('x = joinClassNames(styles.bgUrlAPng, styles.flex)')
    expect(toLookup('styles', 'a-b\'c')).toBe('styles[\'a-b\\\'c\']')
  })

  it('binds a markup attribute, a line per few lookups when it\'s too long for its line', () => {
    expect(transformMarkupClasses('<div\n  class="flex p-2 x"\n>', modules).text).toBe('<div\n  :class="[styles.flex, styles.p2, \'x\']"\n>')
    const long = Array.from({ length: 8 }, (_, i) => `text-(--fc-x-very-long-name-${i})`).join(' ')
    expect(transformMarkupClasses(`<div\n  class="${long}"\n>`, modules).text).toBe([
      '<div',
      '  :class="[',
      '    styles.textVeryLongName0, styles.textVeryLongName1, styles.textVeryLongName2,',
      '    styles.textVeryLongName3, styles.textVeryLongName4, styles.textVeryLongName5,',
      '    styles.textVeryLongName6, styles.textVeryLongName7,',
      '  ]"',
      '>',
    ].join('\n'))
    // measured with the indent the template adds after: 99 columns alone, 105 after
    const fits = Array.from({ length: 4 }, (_, i) => `bg-(--fc-x-muted-color-${i})`).join(' ')
    expect(transformMarkupClasses(`<div\n  class="${fits}"\n>`, modules).text.split('\n').length).toBe(3)
    expect(transformMarkupClasses(`<div\n  class="${fits}"\n>`, modules, '      ').text.split('\n')).toEqual([
      '<div',
      '  :class="[',
      '    styles.bgMutedColor0, styles.bgMutedColor1, styles.bgMutedColor2, styles.bgMutedColor3,',
      '  ]"',
      '>',
    ])
  })

  it('transforms the strings in a bound class, leaving a string with no class', () => {
    const vue = [
      '<svg',
      '  :class="[',
      '    iconClass,',
      '    name === \'prev\'',
      '      ? \'rotate-90 button-reset\'',
      '      : \'-rotate-90\',',
      '  ]"',
      '/>',
    ].join('\n')
    const angular = '<svg [class]="joinClassNames(iconClass, arg.name === \'prev\' ? \'rotate-90\' : \'-rotate-90\')" />'

    const prefixed = transformMarkupClasses(vue, { kind: 'prefix', prefix: 'fc-x-' })
    expect(prefixed.text).toContain('name === \'prev\'\n      ? \'fc-x-rotate-90 fc-x-button-reset\'\n      : \'fc-x--rotate-90\',')
    expect([...prefixed.classNames].sort()).toEqual(['-rotate-90', 'button-reset', 'rotate-90'])
    expect(transformMarkupClasses(angular, { kind: 'prefix', prefix: 'fc-x-' }).text).toBe(
      '<svg [class]="joinClassNames(iconClass, arg.name === \'prev\' ? \'fc-x-rotate-90\' : \'fc-x--rotate-90\')" />',
    )
    expect(transformMarkupClasses(vue, tailwind).text).toContain('? \'rotate-90\'\n      : \'-rotate-90\',')
    expect(transformMarkupClasses(angular, tailwind).text).toBe(angular)
    expect(transformMarkupClasses(vue, modules).text).toBe([
      '<svg',
      '  :class="[',
      '    iconClass,',
      '    name === \'prev\'',
      '      ? [styles.rotate90, styles.buttonReset]',
      '      : styles.negRotate90,',
      '  ]"',
      '/>',
    ].join('\n'))
  })

  it('gives a bound class\'s array of lookups a line per few when it\'s too long for its line', () => {
    const long = Array.from({ length: 8 }, (_, i) => `text-(--fc-x-very-long-name-${i})`).join(' ')
    const markup = ['<svg', '  :class="[', '    iconClass,', '    name === \'prev\'', `      ? '${long}'`, '      : \'flex\',', '  ]"', '/>'].join('\n')
    expect(transformMarkupClasses(markup, modules).text).toBe([
      '<svg',
      '  :class="[',
      '    iconClass,',
      '    name === \'prev\'',
      '      ? [',
      '          styles.textVeryLongName0, styles.textVeryLongName1, styles.textVeryLongName2,',
      '          styles.textVeryLongName3, styles.textVeryLongName4, styles.textVeryLongName5,',
      '          styles.textVeryLongName6, styles.textVeryLongName7,',
      '        ]',
      '      : styles.flex,',
      '  ]"',
      '/>',
    ].join('\n'))
  })

  it('refuses a class glued to a ${}', () => {
    expect(() => transform('x = `flex ${a}-2`', modules)).toThrow(/joins a class to an expression/)
    expect(() => transform('x = `p-${a} flex`', modules)).toThrow(/joins a class to an expression/)
  })

  it('rewrites class strings inside a template literal\'s ${}', () => {
    expect(transform('x = `flex ${a ? \'p-1\' : \'p-2\'}`', modules))
      .toBe('x = joinClassNames(styles.flex, a ? styles.p1 : styles.p2)')
  })
})

describe('the CSS rewrite', () => {
  it('reads hex escapes, and keeps @-rules around what it keeps', () => {
    const css = '.\\66 lex { a: b }\n\n@media print {\n  .p-2 { c: d }\n\n  .m-2 { e: f }\n}\n'
    const result = rewriteCss(css, { rename: (name) => 'x-' + name, keep: (name) => name !== 'p-2' })
    expect(result.css).toBe('.x-flex { a: b }\n\n@media print {\n  .x-m-2 { e: f }\n}\n')
  })

  it('moves a class-less top-level rule out, with its comment, and refuses a nested one', () => {
    const css = '/* sizes */\n:root { --a: 1 }\n\n.flex { a: b }\n'
    const result = rewriteCss(css, { rename: (name) => name }, true)
    expect(result.classless).toBe('/* sizes */\n:root { --a: 1 }\n')
    expect(result.css).toBe('.flex { a: b }\n')
    expect(() => rewriteCss('@media print {\n  :root { --a: 1 }\n}\n', { rename: (name) => name }, true)).toThrow()
  })

  it('reads a CSS comment or string with a brace or an apostrophe in it', () => {
    const css = '.a { /* don\'t } */ b: c }\n\n/* x { */\n.d { e: \'f}\' }\n'
    expect(rewriteCss(css, { rename: (name) => 'x-' + name }).css).toBe('.x-a { /* don\'t } */ b: c }\n\n/* x { */\n.x-d { e: \'f}\' }\n')
  })
})

describe('JSX to h()', () => {
  it('keeps a component a reference, and a line break in a string', () => {
    expect(jsxToH('const a = <icons.Chevron title="a\nb" />\n'))
      .toBe('import { h } from \'preact\'\nconst a = h(icons.Chevron, {\ntitle: \'a\\nb\',\n})\n')
  })
})

describe('type stripping', () => {
  it('keeps the parentheses around an asserted expression', () => {
    const code = 'const x = (a || b) as T\nfunction f(y?: string, z?) {}\n'
    const recorded = new RecordingCode(code)
    stripTypes(parseModule(code, false), recorded)
    const s = new EditableCode(code) // as the generator replays them
    s.apply(recorded.edits)
    expect(s.toString()).toBe('const x = (a || b)\nfunction f(y, z) {}\n')
  })
})

describe('the edit buffer', () => {
  it('slices with the insertions at its edges as magic-string does', () => {
    const s = new EditableCode('abcdef')
    s.appendLeft(2, '<') // goes with "b"
    s.prependRight(2, '>') // goes with "c"
    expect(s.slice(0, 2)).toBe('ab<')
    expect(s.slice(2, 4)).toBe('>cd')
    expect(s.toString()).toBe('ab<>cdef')
  })

  it('drops the insertions inside and at the edges of what it overwrites or removes', () => {
    const s = new EditableCode('abcdef')
    s.prependRight(1, '1')
    s.appendLeft(3, '3')
    s.appendLeft(1, 'kept')
    s.overwrite(1, 3, 'X')
    expect(s.toString()).toBe('akeptXdef')
    s.remove(3, 6)
    expect(s.toString()).toBe('akeptX')
  })

  it('refuses to split what an overwrite wrote, but not what a removal took', () => {
    const s = new EditableCode('abcdef')
    s.overwrite(1, 4, 'X')
    expect(() => s.remove(2, 5)).toThrow()
    expect(() => s.prependRight(3, 'y')).toThrow()
    s.overwrite(0, 5, 'Y') // around it
    expect(s.toString()).toBe('Yf')
    const t = new EditableCode('abcdef')
    t.remove(1, 4)
    t.remove(2, 5)
    expect(t.toString()).toBe('af')
  })

  it('refuses to slice from or to inside what an edit replaced', () => {
    const s = new EditableCode('abcdef')
    s.remove(1, 4)
    expect(() => s.slice(2, 5)).toThrow()
    expect(() => s.slice(0, 3)).toThrow()
    expect(s.slice(1, 5)).toBe('e')
    expect(s.slice(0, 1)).toBe('a')
  })

  it('copies its edits when cloned', () => {
    const s = new EditableCode('abc')
    s.overwrite(0, 1, 'X')
    const clone = s.clone()
    clone.remove(2, 3)
    expect(s.toString()).toBe('Xbc')
    expect(clone.toString()).toBe('Xb')
  })
})

describe('a theme source the build prepares', () => {
  function forkSource(source: string, styling: 'tailwind' | 'css') {
    const prepared = prepareThemeSource(source, { jsx: true, tailwind: { dropResets: true, replacements: [] }, javascript: true })
    return assembleFork(reactWriter, prepared, {
      styling,
      typescript: true,
      scheduler: false,
      prefix: 'fc-classic-',
      moduleNames: null,
      tailwindReplacements: [],
    })
  }

  it('joins the app class last in the theme’s root class callback', () => {
    const source = `export default {
  name: 'x',
  optionDefaults: {
    className: (info) => joinClassNames(
      'flex',
      !info.borderlessTop && 'rounded',
    ),
  },
}
`
    const result = forkSource(source, 'css')['EventCalendar.tsx']
    expect(result).toContain(`className={(info) => joinClassNames(
        'fc-classic-flex',
        !info.borderlessTop && 'fc-classic-rounded',
        typeof userClassName === 'function' ? userClassName(info) : userClassName,
      )}`)
  })

  it('rejects an unsupported root class expression at build time', () => {
    const source = "export default { name: 'x', optionDefaults: { className: `flex` } }"
    expect(() => forkSource(source, 'css')).toThrow("Expected the theme's className")
  })

  it('omits the reset-only scopeClass in Tailwind forks and keeps it in CSS forks', () => {
    const source = 'export default {\n  name: \'x\',\n  optionDefaults: {\n    scopeClass: \'root-reset\',\n    eventClass: \'flex\',\n  },\n}\n'
    const css = forkSource(source, 'css')['EventCalendar.tsx']
    expect(css).toContain("scopeClass={joinClassNames('fc-classic-root-reset', userScopeClass)}")
    expect(css).toMatch(/import FullCalendar, \{[^}]*\bjoinClassNames\b[^}]*\} from '@fullcalendar\/react'/)
    expect(css).not.toContain('userEventClass')
    expect(css).toContain('eventClass="fc-classic-flex"')
    const result = forkSource(source, 'tailwind')['EventCalendar.tsx']
    expect(result).not.toContain('userScopeClass')
    expect(result).not.toContain('scopeClass=')
    expect(result).toContain('eventClass="flex"')
  })

  it('takes a view named buttons as a view', () => {
    const source = 'export default {\n  name: \'x\',\n  views: {\n    buttons: {\n      type: \'dayGrid\',\n      dayCellClass: \'flex\',\n    },\n  },\n}\n'
    expect(forkSource(source, 'css')['EventCalendar.tsx']).toContain('dayCellClass: \'fc-classic-flex\'')
  })
})
