/*
Type-checks generated forks against the locally built packages (@fullcalendar/react and the rest, as
linked in node_modules), in a small app that renders each fork. A program per framework, with and
without the scheduler, so a standard-only fork is checked without the scheduler's types loaded.
The JavaScript forks are checked too, loosely, for names they use but don't import.
*/
import { rmSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'
import { STYLINGS, THEME_NAMES } from '../src/core/types.ts'
import { CSS_MODULES_DECLARATION, type FrameworkName, createAppWriter, fork, typeCheck } from './lib.ts'

const rootDir = join(import.meta.dirname, '.typecheck')
const preactCompatTypes = join(import.meta.dirname, '../node_modules/preact/compat/src/index.d.ts')

const FRAMEWORKS: FrameworkName[] = ['react', 'preact', 'vanilla'] // Vue and Angular: their own tests

describe('generated forks type-check', () => {
  for (const framework of FRAMEWORKS) {
    for (const scheduler of [true, false]) {
      for (const typescript of [true, false]) {
        const name = `${framework}, ${scheduler ? 'with' : 'without'} the scheduler, ${typescript ? 'TypeScript' : 'JavaScript'}`
        it(name, () => {
          const dir = join(rootDir, `${framework}-${scheduler ? 'scheduler' : 'standard'}-${typescript ? 'ts' : 'js'}`)
          rmSync(dir, { recursive: true, force: true })
          const files = writeApp(dir, framework, scheduler, typescript)
          const diagnostics = check(files, framework, typescript)
          expect(diagnostics).toEqual([])
        })
      }
    }
  }

  it('Preact 10, including the scheduler, TypeScript', () => {
    const dir = join(rootDir, 'preact10-scheduler-ts')
    rmSync(dir, { recursive: true, force: true })
    const files = writeApp(dir, 'preact', true, true)
    const preact10 = join(import.meta.dirname, '../node_modules/preact10')
    expect(check(files, 'preact', true, {
      react: [join(preact10, 'compat')],
      preact: [preact10],
      'preact/*': [join(preact10, '*')],
    })).toEqual([])
  })

  // as `npm create vite -- --template vanilla-ts` sets one up: no React types anywhere. The published
  // declarations name preact/compat's `ReactNode`, so content options keep their types
  for (const scheduler of [true, false]) {
    it(`vanilla, ${scheduler ? 'with' : 'without'} the scheduler, TypeScript, in an app without React's types`, () => {
      const dir = join(rootDir, `vanilla-${scheduler ? 'scheduler' : 'standard'}-ts-no-react`)
      rmSync(dir, { recursive: true, force: true })
      const files = writeApp(dir, 'vanilla', scheduler, true)
      expect(check(files, 'vanilla', true, { react: [join(dir, 'no-react')] })).toEqual([])
      // and React's types really weren't found, or the case checks nothing new
      expect(ts.createProgram(files, { types: [], paths: { react: [join(dir, 'no-react')] }, moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext })
        .getSourceFiles().filter((file) => file.fileName.includes('@types/react'))).toEqual([])
    })
  }
})

function writeApp(dir: string, framework: FrameworkName, scheduler: boolean, typescript: boolean): string[] {
  const { write, files } = createAppWriter(dir)
  write('css-modules.d.ts', CSS_MODULES_DECLARATION)

  for (const theme of THEME_NAMES) {
    for (const styling of STYLINGS) {
      const forkDir = `${theme}-${styling}`
      const result = fork({ framework, theme, styling, scheduler, typescript })
      for (const [fileName, text] of Object.entries(result.files)) {
        if (!fileName.endsWith('.css')) {
          write(`${forkDir}/${fileName}`, text)
        }
      }
      write(`${forkDir}/app.${typescript ? 'ts' : 'js'}${framework === 'vanilla' ? '' : 'x'}`, getApp(framework, scheduler, typescript))
    }
  }

  return files
}

/*
An app that wires the fork in as the instructions say
*/
function getApp(framework: FrameworkName, scheduler: boolean, typescript: boolean): string {
  if (framework === 'vanilla') {
    return [
      'import { Calendar } from \'fullcalendar\'',
      'import eventCalendarTheme from \'./event-calendar\'',
      scheduler ? 'import schedulerTheme from \'./scheduler\'\n' : '',
      'const calendar = new Calendar(document.body, {',
      `  plugins: [eventCalendarTheme${scheduler ? ', schedulerTheme' : ''}],`,
      '  initialView: \'dayGridMonth\',',
      '})',
      'calendar.render()',
      '',
    ].join('\n')
  }

  const component = scheduler ? 'Scheduler' : 'EventCalendar'
  const hooks = framework === 'react' ? 'react' : 'preact/hooks'
  return [
    `import { useEffect, useRef } from '${hooks}'`,
    ...(typescript ? [`import type { CalendarRef } from '@fullcalendar/${framework}'`] : []),
    `import { ${component} } from './${component}'`,
    '',
    'export function App() {',
    `  const ref = useRef${typescript ? '<CalendarRef>' : ''}(null)`,
    '  useEffect(() => {',
    `    ref.current${typescript ? '!' : ''}.getApi().next()`,
    '  }, [])',
    '  return (',
    `    <${component}`,
    '      ref={ref}',
    '      id=\'calendar\'',
    '      initialView=\'dayGridMonth\'',
    '      eventClass=\'app-event\'',
    '      buttons={{ prev: { text: \'Back\' } }}',
    '      views={{ dayGrid: { dayMaxEvents: true } }}',
    '    />',
    '  )',
    '}',
    '',
  ].join('\n')
}

function check(
  files: string[],
  framework: FrameworkName,
  typescript: boolean,
  // Only for `pnpm dev`, whose declarations (.tsout) import content types from 'react': this resolves
  // them as a release build's do, to preact/compat. Without it, every content option's callback loses
  // its types. The published declarations don't import 'react', so it changes nothing there
  paths: ts.CompilerOptions['paths'] = framework === 'react' ? undefined : { react: [preactCompatTypes] },
): string[] {
  return typeCheck(files, typescript, rootDir, {
    jsxImportSource: framework === 'preact' ? 'preact' : undefined,
    paths,
  })
}
