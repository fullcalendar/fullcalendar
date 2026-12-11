/*
Angular forks compile with the Angular compiler, ngc, with strict templates and the compiler options a
new Angular app has, against the locally built @fullcalendar/angular (and -scheduler), in a small app
that renders the fork with options, an input and a template of its own. With and without the
scheduler, so a standard-only fork is checked without the scheduler's types.

The paths mapping resolves 'react' to preact/compat, as a release build's declarations already do. It
matters only under `pnpm dev`, whose declarations (.tsout) import content types from 'react', where the
test's own @types/react would otherwise be found: React's `ReactNode` refuses a `TemplateRef`, while
preact/compat's takes any object.
*/
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEME_NAMES } from '../src/core/types.ts'
import { fork } from './lib.ts'

const rootDir = join(import.meta.dirname, '.angular')
const ngcPath = join(import.meta.dirname, '../node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js')
const STYLINGS = ['tailwind', 'css'] as const
const preactCompatTypes = join(import.meta.dirname, '../node_modules/preact/compat/src/index.d.ts')

// CI leaves Angular out: it doesn't build @fullcalendar/angular
describe.skipIf(process.env.THEME_FORK_SKIP_ANGULAR)('Angular forks', () => {
  for (const scheduler of [true, false]) {
    it(`compile with strict templates, ${scheduler ? 'with' : 'without'} the scheduler`, () => {
      const dir = join(rootDir, scheduler ? 'scheduler' : 'standard')
      rmSync(dir, { recursive: true, force: true })
      writeApp(dir, scheduler)
      expect(runNgc(dir)).toEqual([])
    })
  }
})

function writeApp(dir: string, scheduler: boolean): void {
  const appFiles: string[] = []
  const write = (path: string, text: string) => {
    const fullPath = join(dir, path)
    mkdirSync(dirname(fullPath), { recursive: true })
    writeFileSync(fullPath, text)
  }

  for (const theme of THEME_NAMES) {
    for (const styling of STYLINGS) {
      const forkDir = `${theme}-${styling}`
      const result = fork({ framework: 'angular', theme, styling, scheduler, typescript: true })
      for (const [fileName, text] of Object.entries(result.files)) {
        write(`${forkDir}/${fileName}`, text)
      }
      write(`${forkDir}/app.component.ts`, getApp(scheduler))
      appFiles.push(`${forkDir}/app.component.ts`)
    }
  }

  write('tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'preserve',
      lib: ['ES2022', 'DOM'],
      types: [],
      strict: true,
      noImplicitOverride: true,
      noPropertyAccessFromIndexSignature: true,
      noImplicitReturns: true,
      noFallthroughCasesInSwitch: true,
      noUnusedLocals: true,
      noUnusedParameters: true,
      skipLibCheck: true,
      isolatedModules: true,
      experimentalDecorators: true,
      outDir: './out',
      paths: { react: [preactCompatTypes] },
    },
    angularCompilerOptions: {
      strictTemplates: true,
      strictInjectionParameters: true,
      strictInputAccessModifiers: true,
    },
    files: appFiles,
  }, null, 2))
}

/*
An app that renders the fork as the instructions say: with options, one of them a content option
returning the app's own template, a nullable input, and getApi()
*/
function getApp(scheduler: boolean): string {
  const component = scheduler ? 'SchedulerComponent' : 'EventCalendarComponent'
  const file = scheduler ? 'scheduler' : 'event-calendar'
  const tag = scheduler ? 'scheduler' : 'event-calendar'
  return [
    'import { type AfterViewInit, Component, TemplateRef, ViewChild } from \'@angular/core\'',
    'import type { CalendarOptions, EventInput } from \'@fullcalendar/angular\'',
    `import { ${component} } from './${file}.component'`,
    '',
    '@Component({',
    '  selector: \'app-root\',',
    '  standalone: true,',
    `  imports: [${component}],`,
    '  template: `',
    '    <ng-template #eventTime let-arg>',
    '      <b>{{ arg.timeText }}</b>',
    '    </ng-template>',
    `    <${tag} [options]="options" [events]="events" />`,
    '  `,',
    '})',
    'export class AppComponent implements AfterViewInit {',
    `  @ViewChild(${component}) calendar!: ${component}`,
    '  @ViewChild(\'eventTime\', { static: true }) eventTime!: TemplateRef<unknown>',
    '',
    '  options: CalendarOptions = {',
    '    initialView: \'dayGridMonth\',',
    '    eventClass: \'app-event\',',
    '    eventContent: () => this.eventTime,',
    '    buttons: { prev: { text: \'Back\' } },',
    '  }',
    '  events: EventInput[] | null = null // as from an async pipe',
    '',
    '  ngAfterViewInit(): void {',
    '    this.calendar.getApi().next()',
    '  }',
    '}',
    '',
  ].join('\n')
}

function runNgc(dir: string): string[] {
  try {
    execFileSync(process.execPath, [ngcPath, '-p', join(dir, 'tsconfig.json')], { encoding: 'utf8', cwd: dir })
    return []
  } catch (error: any) {
    // without colors, the file and the message on one line each
    const output = String(error.stdout) + String(error.stderr)
    return output.replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter((line) => /error TS|error NG/.test(line))
  }
}
