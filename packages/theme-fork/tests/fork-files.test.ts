/*
The forks the build ships (src/prepare/fork-files.ts, stylesheets.ts), on theme edits the stock themes
don't (yet) have. The build itself checks every Tailwind and css fork of every file against the
writers', so these are the cases that check can't see, or that once got past it
*/
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ForkFile } from '../src/core/fork-file.ts'
import { writeForkFile } from '../src/core/generate.ts'
import { buildModuleNames } from '../src/core/module-names.ts'
import { readClassNames } from '../src/core/stylesheet.ts'
import { checkForkFile, getModuleImportEdits, prepareForkFiles, readForkClasses } from '../src/prepare/fork-files.ts'
import { prepareThemeSource } from '../src/prepare/index.ts'
import { prepareMuiTheme } from '../src/prepare/mui.ts'
import { WRITERS, prepareStockSources } from '../src/prepare/stock-sources.ts'
import { prepareStylesheet } from '../src/prepare/stylesheets.ts'

const themesDir = new URL('../../preact/src/themes/classic/', import.meta.url)
const muiDir = new URL('../../../../theming/ui-mui/src/classic/', import.meta.url)

describe('a fork file\'s edits', () => {
  it('keep a class string beside a type with the same text, in JavaScript', () => {
    const index = readFileSync(new URL('index.tsx', themesDir), 'utf8')
    const patched = index.replace(/blockEventTimeClass: [^\n]*,\n/, 'blockEventTimeClass: (_info: unknown) => \'flex\' as \'flex\',\n')
    expect(patched).not.toBe(index)
    const sources = prepareStockSources('classic', (name) => (name === 'index.tsx' ? patched : readFileSync(new URL(name, themesDir), 'utf8')))
    const classes = readForkClasses(WRITERS.react, sources.react, 'classic')
    const sheet = prepareStylesheet('classic', readFileSync(new URL('theme.css', themesDir), 'utf8'), classes.used, classes.usedWithoutScheduler)
    const names = buildModuleNames(readClassNames(sheet.css), 'classic')
    const file = prepareForkFiles(WRITERS.react, sources.react, 'classic', names).find((item) => item.name === 'EventCalendar.tsx')!

    expect(writeForkFile(file, { styling: 'css', typescript: false, prefix: 'cal-' }, null))
      .toContain('blockEventTimeClass={(_info) => \'cal-flex\'}')
    expect(writeForkFile(file, { styling: 'css-modules', typescript: false, prefix: null }, names))
      .toContain('blockEventTimeClass={(_info) => styles.flex}')
  })

  it('import joinClassNames for a CSS module\'s lookups when the source doesn\'t', () => {
    const source = 'export default {\n  name: \'x\',\n  optionDefaults: {\n    buttonGroupClass: \'flex flex-row\',\n  },\n}\n'
    const prepared = prepareThemeSource(source, { jsx: true, tailwind: { dropResets: true, replacements: [] }, javascript: true })
    const names = buildModuleNames(['flex', 'flex-row'], 'classic')
    const file = prepareForkFiles(WRITERS.react, prepared, 'classic', names).find((item) => item.name === 'EventCalendar.tsx')!
    for (const typescript of [true, false]) {
      const code = writeForkFile(file, { styling: 'css-modules', typescript, prefix: null }, names)
      expect(code).toContain('import { joinClassNames } from \'@fullcalendar/react\'\nimport styles from \'./theme.module.css\'\n')
      expect(code).toContain('buttonGroupClass={joinClassNames(styles.flex, styles.flexRow)}')
    }
  })

  it('strip the types inside a class string\'s ${} before its CSS-module lookups replace it', () => {
    const source = 'export default {\n  name: \'x\',\n  optionDefaults: {\n' +
      '    dayCellClass: (info: { isToday: unknown }) => `flex ${(info.isToday as boolean) ? \'p-2\' : \'\'}`,\n  },\n}\n'
    const prepared = prepareThemeSource(source, { jsx: true, tailwind: { dropResets: true, replacements: [] }, javascript: true })
    const names = buildModuleNames(['flex', 'p-2'], 'classic')
    const file = prepareForkFiles(WRITERS.react, prepared, 'classic', names).find((item) => item.name === 'EventCalendar.tsx')!
    const code = writeForkFile(file, { styling: 'css-modules', typescript: false, prefix: null }, names)
    expect(code).toContain('styles.flex, (info.isToday) ? styles.p2 : \'\'')
    expect(code).not.toContain(' as boolean')
  })

  it('keep a CSS module\'s import where the JavaScript strip takes out the line after the imports', () => {
    const { files } = prepareMuiTheme((name) => {
      const text = readFileSync(new URL(name, muiDir), 'utf8')
      return name === 'icons.tsx' ? text.replace(/((?:^import .*\n)+)/m, '$1type Unused = string\n') : text
    })
    const icons: ForkFile = files.find((item) => item.name === 'icons.tsx')!
    const names = buildModuleNames(icons.code.match(/[\w:-]+/g)!, 'classic')
    icons.edits.cssModules.push(...getModuleImportEdits(icons, names, '@fullcalendar/react'))
    checkForkFile(icons, names, null)
    expect(writeForkFile(icons, { styling: 'css-modules', typescript: false, prefix: null }, names))
      .toContain('import styles from \'./theme.module.css\'\n')
  })
})

describe('a fork\'s stylesheet', () => {
  it('refuses a {{ of the CSS\'s own, which a fork would read as a class', () => {
    const css = '.flex { display: flex }\n.x::before { content: "{{title}}" }\n'
    expect(() => prepareStylesheet('classic', css, new Set(['flex']), new Set(['flex']))).toThrow(/\{\{ or \}\}/)
  })
})
