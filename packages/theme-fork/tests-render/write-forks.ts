/*
Writes the forks the rendering checks import, before Vite serves them: every case in matrix.ts for
the size FORK_RENDER_SIZE names (`smoke`, `classic`, the default, or `full`).

- **From the source or from the packed packages.** By default the forks come from the generator's
  source (src/entries/). With THEME_FORK_PACKS set to a directory of packed tarballs (scripts/pack.sh),
  each fork is written by running the packed framework package's own `bin`, as an app would, and must
  be byte-for-byte what the source generates. So the release run renders what ships.
- **Tailwind.** A Tailwind fork has no stylesheet of its own: the app's Tailwind build makes one. Each is
  compiled here with Tailwind 4, from the classes in the fork's files, Preflight included
  (`tailwind.css` in the fork's directory), as a production build would. `preflight.css` is the same build with no classes, which
  the stock side of a Tailwind comparison renders with, as the stock theme would in a Tailwind app.
- **Angular.** The forks are compiled ahead of time with ngc, as an Angular app's build would, with
  host components the test mounts them in.
*/
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { compile, optimize } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import type { ForkOptions, ForkResult } from '../src/core/types.ts'
import * as angular from '../src/entries/angular.ts'
import * as preact from '../src/entries/preact.ts'
import * as react from '../src/entries/react.ts'
import * as vanilla from '../src/entries/vanilla.ts'
import * as vue3 from '../src/entries/vue3.ts'
import * as mui from '../src/entries/mui.ts'
import {
  DARK_ATTR,
  DARK_CLASS,
  type Framework,
  type MuiCase,
  type PaletteCase,
  type RenderCase,
  type RenderSize,
  getPaletteCases,
  getMarkupCase,
  getMuiCases,
  getRenderCases,
} from './matrix.ts'

const forksDir = fileURLToPath(new URL('./.forks/', import.meta.url))
const ngcPath = fileURLToPath(new URL('../node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js', import.meta.url))
const entries = { react, preact, vanilla, vue3, angular }

// each framework's package, and the start of its tarball's name
const PACKAGES: Record<Framework, [string, string]> = {
  react: ['@fullcalendar/react', 'fullcalendar-react-'],
  preact: ['@fullcalendar/preact', 'fullcalendar-preact-'],
  vanilla: ['fullcalendar', 'fullcalendar-'],
  vue3: ['@fullcalendar/vue3', 'fullcalendar-vue3-'],
  angular: ['@fullcalendar/angular', 'fullcalendar-angular-'],
}

export default async function setup() {
  // Vitest runs a global setup for the root project and again for the browser instance
  if (process.env.THEME_FORK_FORKS_WRITTEN) {
    return
  }
  process.env.THEME_FORK_FORKS_WRITTEN = '1'
  const size = getSize()
  const packsDir = process.env.THEME_FORK_PACKS
  const fork = packsDir ? forkFromPacked(packsDir) : forkFromSource
  rmSync(forksDir, { recursive: true, force: true })
  mkdirSync(forksDir, { recursive: true })

  // CI leaves Angular out (vitest.render.config.ts)
  const skipAngular = Boolean(process.env.THEME_FORK_SKIP_ANGULAR)
  const renderCases = getRenderCases(size).filter((renderCase) => !skipAngular || renderCase.framework !== 'angular')
  for (const renderCase of renderCases) {
    const dir = getDir(renderCase)
    write(dir, renderFiles(renderCase, fork))
    if (renderCase.styling === 'tailwind') {
      writeFileSync(dir + 'tailwind.css', await compileTailwind(dir))
    }
  }
  for (const paletteCase of getPaletteCases(size)) {
    write(forksDir + paletteCase.id + '/', paletteFiles(paletteCase, fork))
  }
  // MUI's, from the source even with THEME_FORK_PACKS: the packed run doesn't pack @fullcalendar/mui
  const muiCases = getMuiCases(size)
  for (const theme of new Set(muiCases.map((muiCase) => muiCase.theme))) {
    // the stock components, as @fullcalendar/mui's source has them, beside the forks
    const from = fileURLToPath(new URL(`../../../../theming/ui-mui/src/${theme}/`, import.meta.url))
    const to = `${forksDir}mui-stock-${theme}/`
    mkdirSync(to, { recursive: true })
    for (const fileName of readdirSync(from).filter((name) => /\.(tsx|css)$/.test(name))) {
      copyFileSync(from + fileName, to + fileName)
    }
  }
  for (const muiCase of muiCases) {
    const dir = forksDir + muiCase.id + '/'
    write(dir, muiFiles(muiCase))
    if (muiCase.styling === 'tailwind') {
      writeFileSync(dir + 'tailwind.css', await compileTailwind(dir))
    }
  }
  writeFileSync(forksDir + 'preflight.css', await compileTailwind(null))

  const angularCases = renderCases.filter((renderCase) => renderCase.framework === 'angular')
  if (angularCases.length) {
    writeAngularHosts(angularCases)
    execFileSync(process.execPath, [ngcPath, '-p', forksDir + 'angular/tsconfig.json'], { stdio: 'inherit' })
  }
  console.log(
    `Wrote ${renderCases.length} forks, ${muiCases.length} MUI forks and ${getPaletteCases(size).length} palettes (${size}), ` +
    `from ${packsDir ? 'the packed packages' : 'the source'}${skipAngular ? ', leaving Angular out (THEME_FORK_SKIP_ANGULAR)' : ''}`,
  )
}

export function getSize(): RenderSize {
  const size = process.env.FORK_RENDER_SIZE || 'classic'
  if (size !== 'smoke' && size !== 'classic' && size !== 'full') {
    throw new Error(`FORK_RENDER_SIZE is smoke, classic or full, not ${size}`)
  }
  return size
}

function getDir(renderCase: RenderCase): string {
  return forksDir + (renderCase.framework === 'angular' ? 'angular/' : '') + renderCase.id + '/'
}

function getOutArg(renderCase: RenderCase): string {
  return (renderCase.framework === 'angular' ? 'angular/' : '') + renderCase.id
}

// The browser setup and the verification fingerprint must generate the same files.
export function muiFiles({ theme, styling, typescript, scheduler, id }: MuiCase) {
  return mui.forkTheme({ theme, styling, typescript, scheduler, outDir: id }).files
}

export function renderFiles(renderCase: RenderCase, fork = forkFromSource) {
  return fork(renderCase.framework, {
    theme: renderCase.theme,
    styling: renderCase.styling,
    typescript: renderCase.typescript,
    scheduler: renderCase.scheduler,
    ...getColorSchemeOptions(renderCase.colorScheme),
  }, getOutArg(renderCase))
}

export function paletteFiles(paletteCase: PaletteCase, fork = forkFromSource) {
  return fork('react', {
    theme: paletteCase.theme,
    palette: paletteCase.palette || undefined,
    paletteOnly: true,
    ...getColorSchemeOptions(paletteCase.colorScheme),
  }, paletteCase.id)
}

function getColorSchemeOptions(colorScheme: ForkOptions['colorScheme']) {
  return {
    colorScheme,
    darkClass: colorScheme === 'class' ? DARK_CLASS : undefined,
    darkAttr: colorScheme === 'attr' ? DARK_ATTR : undefined,
  }
}

type Fork = (framework: Framework, options: ForkOptions, out: string) => Record<string, string>

const forkFromSource: Fork = (framework, options, out) => {
  return (entries[framework].forkTheme({ ...options, outDir: out }) as ForkResult).files
}

/*
Runs the packed package's bin, `theme-fork` with every choice as a flag, in .forks/, and reads back what it
wrote. Each package's tarball is unpacked once, into .forks/.packed/
*/
function forkFromPacked(packsDir: string): Fork {
  const tarballs = readdirSync(packsDir)
  const unpacked = new Set<Framework>()
  return (framework, options, out) => {
    const [packageName, tarballStart] = PACKAGES[framework]
    const packageDir = `${forksDir}.packed/${framework}/`
    if (!unpacked.has(framework)) {
      const tarball = tarballs.find((name) => name.startsWith(tarballStart) && /^\d/.test(name.slice(tarballStart.length)))
      if (!tarball) {
        throw new Error(`No ${packageName} tarball in ${packsDir}`)
      }
      mkdirSync(packageDir, { recursive: true })
      execFileSync('tar', ['-xzf', `${packsDir}/${tarball}`, '-C', packageDir])
      unpacked.add(framework)
    }
    const argv = ['theme-fork', options.theme, '--out', out, '--color-scheme', options.colorScheme, '--json']
    if (options.darkClass) {
      argv.push('--dark-class', options.darkClass)
    }
    if (options.darkAttr) {
      argv.push('--dark-attr', options.darkAttr)
    }
    if (options.palette) {
      argv.push('--palette', options.palette)
    }
    if (options.paletteOnly) {
      argv.push('--palette-only')
    } else {
      argv.push('--styling', options.styling!, options.scheduler ? '--scheduler' : '--no-scheduler')
      if (framework !== 'angular') {
        argv.push(options.typescript ? '--ts' : '--js')
      }
    }
    const report = JSON.parse(execFileSync(process.execPath, [`${packageDir}package/bin/fork.js`, ...argv], {
      cwd: forksDir,
      encoding: 'utf8',
    }))
    if (!report.ok || report.package !== packageName) {
      throw new Error(`${packageName} ${argv.join(' ')}: ${JSON.stringify(report)}`)
    }
    const files: Record<string, string> = {}
    for (const path of report.files as string[]) {
      files[path.slice(out.length + 1)] = readFileSync(forksDir + path, 'utf8')
    }
    // what ships must be what the source generates, or the build is stale
    const expected = forkFromSource(framework, options, out)
    if (JSON.stringify(files) !== JSON.stringify(expected)) {
      throw new Error(`${packageName} ${argv.join(' ')}: the packed package's fork isn't what the source generates`)
    }
    return files
  }
}

function write(dir: string, files: Record<string, string>) {
  mkdirSync(dir, { recursive: true })
  for (const [fileName, text] of Object.entries(files)) {
    writeFileSync(dir + fileName, text)
  }
}

/*
Tailwind 4 with Preflight, and the utilities for the classes in the fork's files (or none), as an app's
`@import "tailwindcss"` with the fork's directory as a source, optimized as a production build is (Lightning
CSS). Unoptimized, `leading-[1.090909]` (the stock source's xxsTextClass) gives 11.98 px lines where the
stock theme.css, and the production build, round it to 1.09091 and 12 px
*/
async function compileTailwind(dir: string | null): Promise<string> {
  const compiler = await compile('@import "tailwindcss" source(none);\n', {
    base: forksDir,
    onDependency() {},
  })
  const candidates = dir
    ? new Scanner({}).scanFiles(readdirSync(dir).map((name) => ({
      content: readFileSync(dir + name, 'utf8'),
      extension: name.split('.').pop()!,
    })))
    : []
  const optimized = optimize(compiler.build(candidates), { minify: false })
  return typeof optimized === 'string' ? optimized : optimized.code
}

/*
A host component per Angular fork, named after its case (`host_angular_classic_css`), with the fork's
Scheduler, or its EventCalendar without the scheduler; and <full-calendar> for the stock theme; and the
Monarch fork with a content option that returns the app's own template
*/
function writeAngularHosts(angularCases: RenderCase[]) {
  const getName = (renderCase: RenderCase) => renderCase.id.replace(/-/g, '_')
  const lines = [
    'import { Component, Input, type OnInit, TemplateRef, ViewChild } from \'@angular/core\'',
    'import { type CalendarOptions, FullCalendarModule } from \'@fullcalendar/angular\'',
    ...angularCases.map((renderCase) => renderCase.scheduler
      ? `import { SchedulerComponent as ${getName(renderCase)} } from './${renderCase.id}/scheduler.component'`
      : `import { EventCalendarComponent as ${getName(renderCase)} } from './${renderCase.id}/event-calendar.component'`),
    '',
    '@Component({ selector: \'stock-host\', standalone: true, imports: [FullCalendarModule], template: \'<full-calendar [options]="options" />\' })',
    'export class StockHost { @Input() options?: CalendarOptions }',
    '',
    ...angularCases.flatMap((renderCase) => [
      '@Component({',
      `  selector: 'host-${renderCase.id}',`,
      '  standalone: true,',
      `  imports: [${getName(renderCase)}],`,
      `  template: '<${renderCase.scheduler ? 'scheduler' : 'event-calendar'} [options]="options" />',`,
      '})',
      `export class host_${getName(renderCase)} { @Input() options?: CalendarOptions }`,
      '',
    ]),
  ]
  const optionCase = getMarkupCase(angularCases, 'angular')
  lines.push(
    '@Component({',
    '  selector: \'option-template-host\',',
    '  standalone: true,',
    `  imports: [${getName(optionCase)}],`,
    '  template: `',
    '    <ng-template #appEvent let-arg><b class="app-event">{{ arg.event.title }}</b></ng-template>',
    '    <scheduler [options]="calendarOptions" />',
    '  `,',
    '})',
    'export class OptionTemplateHost implements OnInit {',
    '  @Input() options?: CalendarOptions',
    '  @ViewChild(\'appEvent\', { static: true }) appEvent!: TemplateRef<unknown>',
    '  calendarOptions: CalendarOptions = {}',
    '  ngOnInit(): void {',
    '    this.calendarOptions = { ...this.options, eventContent: () => this.appEvent }',
    '  }',
    '}',
    '',
  )
  writeFileSync(forksDir + 'angular/hosts.ts', lines.join('\n'))
  writeFileSync(forksDir + 'angular/tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      lib: ['ES2022', 'DOM'],
      types: [],
      strict: true,
      skipLibCheck: true,
      experimentalDecorators: true,
      outDir: './out',
      paths: { react: ['./no-react'] }, // as in an Angular app, without React's types
    },
    angularCompilerOptions: { strictTemplates: true },
    files: ['hosts.ts'],
  }, null, 2))
}
