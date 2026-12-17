/*
MUI forks (src/prepare/mui.ts, src/core/generate.ts): the files each combination writes, what's in them, what the
generator refuses, and that they type-check in an app wired as the steps say. @mui/material resolves
from @fullcalendar/mui's own install (theming/ui-mui), as this package doesn't depend on it.
*/
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rewriteCss } from '../src/prepare/css.ts'
import { type ForkOptions, type ForkResult, type MuiForkOptions, STYLINGS, THEME_NAMES, ThemeForkError } from '../src/core/types.ts'
import * as mui from '../src/entries/mui.ts'
import { CSS_MODULES_DECLARATION, createAppWriter, typeCheck } from './lib.ts'
import { withoutReactImport } from '../src/prepare/mui.ts'

const muiDir = join(import.meta.dirname, '../../../../theming/ui-mui')
const rootDir = join(import.meta.dirname, '.typecheck-mui')

const ALL_FILES = ['EventCalendar', 'Scheduler', 'EventCalendarFrame', 'EventCalendarToolbar', 'EventCalendarViews', 'SchedulerViews', 'icons']
const SCHEDULER_FILES = ['Scheduler', 'SchedulerViews']

interface Combo {
  theme: (typeof THEME_NAMES)[number]
  styling: (typeof STYLINGS)[number]
  scheduler: boolean
  typescript: boolean
}

const combos: Combo[] = THEME_NAMES.flatMap((theme) => STYLINGS.flatMap((styling) => [true, false].flatMap((scheduler) => (
  [true, false].map((typescript) => ({ theme, styling, scheduler, typescript }))
))))

function name(combo: Combo): string {
  return [combo.theme, combo.styling, combo.scheduler ? 'scheduler' : 'no-scheduler', combo.typescript ? 'ts' : 'js'].join('-')
}

function forkMui(combo: Combo, extra: Partial<MuiForkOptions> = {}): ForkResult {
  return mui.forkTheme({ outDir: 'src/calendar-theme', ...combo, ...extra })
}

describe('MUI forks', () => {
  for (const combo of combos) {
    it(name(combo), () => {
      const result = forkMui(combo)
      const extension = combo.typescript ? '.tsx' : '.jsx'
      const stylesheet = { css: 'theme.css', 'css-modules': 'theme.module.css', tailwind: null }[combo.styling]
      const components = ALL_FILES.filter((file) => combo.scheduler || !SCHEDULER_FILES.includes(file))
      expect(Object.keys(result.files)).toEqual([
        ...components.map((file) => file + extension),
        ...(stylesheet ? [stylesheet] : []),
      ])
      expect(result.warnings).toEqual([])
      expect(result.command).toBe(
        `npx @fullcalendar/mui theme-fork ${combo.theme} --out src/calendar-theme --styling ${combo.styling} ` +
        `${combo.typescript ? '--ts' : '--js'} ${combo.scheduler ? '--scheduler' : '--no-scheduler'}`,
      )

      for (const [fileName, text] of Object.entries(result.files)) {
        expect(text.split('\n').slice(0, 2).join('\n'), fileName).toContain(`Forked from @fullcalendar/mui@${mui.templates.version} ${combo.theme}`)
        expect(text, fileName).not.toMatch(/NoPlugins/)
      }

      const code = Object.entries(result.files).filter(([fileName]) => !fileName.endsWith('.css')).map(([, text]) => text).join('\n')
      // the frame's `sx` values are CSS, untouched by the class transform
      expect(result.files['EventCalendarFrame' + extension]).toContain('display: \'flex\'')
      if (!combo.typescript) {
        expect(code).not.toMatch(/\binterface\b|\btype \w+ =|import type|: string\b/)
      }

      if (combo.styling === 'css') {
        const classes = rewriteCss(result.files['theme.css'], { rename: (className) => className }).classNames
        const prefixed = new Set(code.match(/\bfc-[a-z]+-[^\s'"`]+/g))
        expect([...prefixed].filter((className) => !classes.has(className)), 'classes without a rule').toEqual([])
        expect(code).not.toMatch(/['"`](root-reset|button-reset|link-reset)\b/)
      }
      if (combo.styling === 'css-modules') {
        const classes = rewriteCss(result.files['theme.module.css'], { rename: (className) => className }).classNames
        const lookups = new Set([...code.matchAll(/\bstyles\.(\w+)/g)].map((match) => match[1]))
        expect([...lookups].filter((lookup) => !classes.has(lookup)), 'lookups without a rule').toEqual([])
        expect([...classes].filter((className) => !lookups.has(className)), 'rules nothing looks up').toEqual([])
        for (const [fileName, text] of Object.entries(result.files)) {
          if (!fileName.endsWith('.css')) {
            expect(text.includes('import styles from \'./theme.module.css\''), fileName).toBe(/\bstyles\./.test(text))
          }
        }
      }
      if (combo.styling === 'tailwind') {
        expect(code).toContain('scopeClass={scopeClass}')
        expect(code).not.toMatch(/\b(root-reset|button-reset|link-reset)\b/)
      }
    })
  }
})

describe('MUI forks with and without the scheduler', () => {
  for (const combo of combos.filter((item) => item.scheduler)) {
    it(name(combo).replace('-scheduler', ''), () => {
      const withScheduler = forkMui(combo)
      const without = forkMui({ ...combo, scheduler: false })
      for (const [fileName, text] of Object.entries(without.files)) {
        if (!fileName.endsWith('.css')) {
          const strip = (fileText: string) => fileText.replace(/^(\/\/ )?Command: .*$/m, '')
          expect(strip(text), fileName).toBe(strip(withScheduler.files[fileName]))
        }
      }
    })
  }
})

describe('MUI forks are the stock components\' files', () => {
  // but for `import React`, which the automatic JSX runtime doesn't read
  it('a Tailwind fork\'s frame and toolbar are the stock ones', () => {
    for (const theme of THEME_NAMES) {
      const result = forkMui({ theme, styling: 'tailwind', scheduler: true, typescript: true })
      for (const fileName of ['EventCalendarFrame.tsx', 'EventCalendarToolbar.tsx']) {
        const stock = withoutReactImport(readFileSync(join(muiDir, 'src', theme, fileName), 'utf8')
          .replace(/EventCalendarNoPlugins/g, 'EventCalendar')
          .replace(/SchedulerNoPlugins/g, 'Scheduler'))
        const forked = result.files[fileName].replace(/^(\/\/ .*\n)+\n/, '')
        expect(forked, `${theme} ${fileName}`).toBe(stock.replace(/\n+$/, '\n'))
      }
    }
  })
})

describe('MUI fork options', () => {
  const base = { theme: 'monarch', styling: 'css' } as const

  it.each([
    [{ palette: 'purple' }, 'a palette'],
    [{ paletteOnly: true }, 'paletteOnly'],
    [{ colorScheme: 'prop' }, 'a color scheme'],
    [{ colorScheme: 'class', darkClass: 'dark' }, 'a color scheme, a dark class'],
  ] as [Partial<ForkOptions>, string][])('refuses %j', (extra, what) => {
    // not in MuiForkOptions, but a JavaScript caller can pass them
    const options = { ...base, ...extra } as MuiForkOptions
    expect(() => mui.forkTheme(options)).toThrow(ThemeForkError)
    expect(() => mui.forkTheme(options)).toThrow(`take no ${what}`)
  })

  it('lists no palettes or color schemes', () => {
    const listing = mui.listThemes()
    expect(listing.package).toBe('@fullcalendar/mui')
    expect(listing.colorSchemes).toEqual([])
    expect(listing.themes.every((theme) => !theme.palettes.length && theme.defaultPalette === null)).toBe(true)
    expect(listing.stylings).toEqual(['tailwind', 'css', 'css-modules'])
  })

  it('wires the fork in place of the stock components', () => {
    const result = mui.forkTheme({ ...base, outDir: 'src/calendar-theme' })
    expect(result.instructions.removeImports).toEqual([
      '@fullcalendar/mui/monarch/EventCalendar',
      '@fullcalendar/mui/monarch/ResourceTimeline',
      '@fullcalendar/mui/monarch/ResourceTimeGrid',
      '@fullcalendar/mui/monarch/theme.css',
    ])
    expect(result.instructions.addImports).toEqual(['theme.css'])
    expect(result.instructions.keepImports).toEqual(['@fullcalendar/react/skeleton.css'])
    expect(result.instructions.components.map((item) => [item.from, item.to, item.file])).toEqual([
      ['EventCalendar', 'EventCalendar', 'EventCalendar.tsx'],
      ['ResourceTimeline', 'Scheduler', 'Scheduler.tsx'],
      ['ResourceTimeGrid', 'Scheduler', 'Scheduler.tsx'],
    ])
    const steps = result.instructions.steps.join('\n')
    expect(steps).toContain('@fullcalendar/react/daygrid')
    expect(steps).toContain('@fullcalendar/react-scheduler/resource-timeline')
    expect(steps).toContain('cssVariables: true')
    expect(steps).not.toMatch(/dark mode/i)

    // the plugins in the order each stock component passes them
    expect(steps).toContain('ResourceTimeline: the plugins @fullcalendar/react-scheduler/adaptive, @fullcalendar/react/interaction, @fullcalendar/react-scheduler/resource-timeline;')

    // without the scheduler, the stock ResourceTimeline and ResourceTimeGrid may stay, with theme.css
    const standard = mui.forkTheme({ ...base, outDir: 'src/calendar-theme', scheduler: false })
    expect(standard.instructions.removeImports).toEqual(['@fullcalendar/mui/monarch/EventCalendar'])
    expect(standard.instructions.steps[0]).toBe(
      'Remove the stock EventCalendar\'s import, @fullcalendar/mui/monarch/EventCalendar, and @fullcalendar/mui/monarch/theme.css too, ' +
      'unless the app still renders the stock ResourceTimeline or ResourceTimeGrid, which need it',
    )
  })
})

/*
Each fork in an app that renders its components with the plugins and views they need, type-checked as
typecheck.test.ts checks the other React forks: strictly for TypeScript, and for missing or unused
names for JavaScript
*/
describe('MUI forks type-check', () => {
  for (const scheduler of [true, false]) {
    for (const typescript of [true, false]) {
      it(`${scheduler ? 'with' : 'without'} the scheduler, ${typescript ? 'TypeScript' : 'JavaScript'}`, () => {
        const dir = join(rootDir, `${scheduler ? 'scheduler' : 'standard'}-${typescript ? 'ts' : 'js'}`)
        rmSync(dir, { recursive: true, force: true })
        const { write, files } = createAppWriter(dir)
        write('css-modules.d.ts', CSS_MODULES_DECLARATION)
        for (const theme of THEME_NAMES) {
          for (const styling of STYLINGS) {
            const result = forkMui({ theme, styling, scheduler, typescript })
            for (const [fileName, text] of Object.entries(result.files)) {
              if (!fileName.endsWith('.css')) {
                write(`${theme}-${styling}/${fileName}`, text)
              }
            }
            write(`${theme}-${styling}/app.${typescript ? 'tsx' : 'jsx'}`, getApp(scheduler))
          }
        }
        expect(check(files, typescript)).toEqual([])
      })
    }
  }
})

function getApp(scheduler: boolean): string {
  return [
    'import dayGridPlugin from \'@fullcalendar/react/daygrid\'',
    'import interactionPlugin from \'@fullcalendar/react/interaction\'',
    ...(scheduler ? ['import resourceTimelinePlugin from \'@fullcalendar/react-scheduler/resource-timeline\''] : []),
    'import EventCalendar from \'./EventCalendar\'',
    ...(scheduler ? ['import Scheduler from \'./Scheduler\''] : []),
    '',
    'export function App() {',
    '  return (',
    '    <>',
    '      <EventCalendar',
    '        plugins={[dayGridPlugin, interactionPlugin]}',
    '        availableViews={[\'dayGridMonth\']}',
    '        addButton={{ text: \'Add\', click() {} }}',
    '        height={600}',
    '        editable',
    '      />',
    ...(scheduler
      ? [
          '      <Scheduler',
          '        plugins={[resourceTimelinePlugin, interactionPlugin]}',
          '        availableViews={[\'resourceTimelineWeek\']}',
          '        resources={[{ id: \'a\', title: \'A\' }]}',
          '        resourceGroupField=\'group\'',
          '      />',
        ]
      : []),
    '    </>',
    '  )',
    '}',
    '',
  ].join('\n')
}

function check(files: string[], typescript: boolean): string[] {
  return typeCheck(files, typescript, rootDir, { paths: { '@mui/*': [join(muiDir, 'node_modules/@mui/*')] } })
}

describe('MUI sources at build time', () => {
  it('keep `import React` when anything else reads React', () => {
    expect(withoutReactImport('import React from \'react\'\nconst { useId } = React\n')).toContain('import React')
    expect(withoutReactImport('import React from \'react\'\nconst x: React.ReactNode = null\n')).toContain('import React')
    expect(withoutReactImport('import React from \'react\'\nconst x = 1\n')).toBe('const x = 1\n')
    expect(withoutReactImport('import React, { type ReactNode } from \'react\'\nlet x: ReactNode\n'))
      .toBe('import type { ReactNode } from \'react\'\nlet x: ReactNode\n')
  })
})
