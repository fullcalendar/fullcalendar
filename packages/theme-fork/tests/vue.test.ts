/*
Vue forks compile and type-check as a Vue app would build them: every component through
@vue/compiler-sfc, as @vitejs/plugin-vue does, and each set of forks with vue-tsc against the locally
built @fullcalendar/vue3 (and -scheduler), in a small app that renders the fork with its options, a
content option among them, and a template ref. With and without the scheduler, so a standard-only fork
is checked without the scheduler's types. JavaScript forks are checked loosely, as in typecheck.test.ts.
*/
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'
import { STYLINGS, THEME_NAMES } from '../src/core/types.ts'
import { CSS_MODULES_DECLARATION, JS_DIAGNOSTICS, fork, getStrictnessOptions } from './lib.ts'

const rootDir = join(import.meta.dirname, '.vue')
const vueTscPath = join(import.meta.dirname, '../node_modules/vue-tsc/bin/vue-tsc.js')

// the codes typecheck.test.ts checks JavaScript forks for: names missing, imports missing or unused

describe('Vue forks', () => {
  for (const scheduler of [true, false]) {
    for (const typescript of [true, false]) {
      const name = `${scheduler ? 'with' : 'without'} the scheduler, ${typescript ? 'TypeScript' : 'JavaScript'}`
      it(`compile and type-check, ${name}`, () => {
        const dir = join(rootDir, `${scheduler ? 'scheduler' : 'standard'}-${typescript ? 'ts' : 'js'}`)
        rmSync(dir, { recursive: true, force: true })
        const vueFiles = writeApp(dir, scheduler, typescript)

        for (const file of vueFiles) {
          expect(compileSfc(file), file.slice(rootDir.length + 1)).toEqual([])
        }
        expect(runVueTsc(dir, typescript)).toEqual([])
      })
    }
  }
})

function writeApp(dir: string, scheduler: boolean, typescript: boolean): string[] {
  const vueFiles: string[] = []
  const write = (path: string, text: string) => {
    const fullPath = join(dir, path)
    mkdirSync(dirname(fullPath), { recursive: true })
    writeFileSync(fullPath, text)
    if (path.endsWith('.vue')) {
      vueFiles.push(fullPath)
    }
  }

  write('env.d.ts', CSS_MODULES_DECLARATION)
  write('tsconfig.json', JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'ESNext',
      moduleResolution: 'Bundler',
      lib: ['ES2022', 'DOM'],
      types: [],
      skipLibCheck: true,
      noEmit: true,
      ...getStrictnessOptions(typescript),
    },
    include: ['**/*.vue', '**/*.ts'],
  }, null, 2))

  for (const theme of THEME_NAMES) {
    for (const styling of STYLINGS) {
      const forkDir = `${theme}-${styling}`
      const result = fork({ framework: 'vue3', theme, styling, scheduler, typescript })
      for (const [fileName, text] of Object.entries(result.files)) {
        write(`${forkDir}/${fileName}`, text)
      }
      write(`${forkDir}/App.vue`, getApp(scheduler, typescript))
    }
  }

  return vueFiles
}

/*
An app that renders the fork as the instructions say: its options, a content option among them, and a
template ref
*/
function getApp(scheduler: boolean, typescript: boolean): string {
  const component = scheduler ? 'Scheduler' : 'EventCalendar'
  return [
    `<script setup${typescript ? ' lang="ts"' : ''}>`,
    'import { onMounted, ref } from \'vue\'',
    ...(typescript ? ['import type { CalendarOptions } from \'@fullcalendar/vue3\''] : []),
    `import ${component} from './${component}.vue'`,
    '',
    `const calendar = ref${typescript ? `<InstanceType<typeof ${component}>>` : ''}()`,
    `const options = ref${typescript ? '<CalendarOptions>' : ''}({`,
    '  initialView: \'dayGridMonth\',',
    '  eventClass: \'app-event\',',
    '  eventContent: (arg) => ({ html: `<b>${arg.timeText}</b>` }),',
    '  buttons: { prev: { text: \'Back\' } },',
    '})',
    '',
    'onMounted(() => {',
    `  calendar.value${typescript ? '!' : ''}.getApi().next()`,
    '})',
    '</script>',
    '',
    '<template>',
    `  <${component} ref="calendar" :options="options" class="app-calendar" />`,
    '</template>',
    '',
  ].join('\n')
}

/*
Compiles a component as @vitejs/plugin-vue does, in development (the template compiled on its own)
and in production (the template inlined into the setup function). Returns the errors and warnings.
*/
function compileSfc(file: string): string[] {
  const source = readFileSync(file, 'utf8')
  const { descriptor, errors } = parse(source, { filename: file })
  const problems = errors.map(String)
  const id = 'test'
  const warn = (message: string) => problems.push(message)

  for (const inlineTemplate of [false, true]) {
    const script = compileScript(descriptor, { id, inlineTemplate, fs: undefined })
    if (script.warnings) {
      problems.push(...script.warnings)
    }
    if (!inlineTemplate && descriptor.template) {
      const template = compileTemplate({
        id,
        filename: file,
        source: descriptor.template.content,
        compilerOptions: { bindingMetadata: script.bindings },
      })
      problems.push(...template.errors.map(String), ...template.tips)
    }
  }
  for (const style of descriptor.styles) {
    if (!style.src) {
      warn('a <style> without a src')
    }
  }
  return problems
}

function runVueTsc(dir: string, typescript: boolean): string[] {
  try {
    execFileSync(process.execPath, [vueTscPath, '-p', join(dir, 'tsconfig.json')], { encoding: 'utf8' })
    return []
  } catch (error: any) {
    const lines = String(error.stdout).split('\n').filter((line) => /error TS\d+/.test(line))
    return typescript ? lines : lines.filter((line) => JS_DIAGNOSTICS.some((code) => line.includes(`TS${code}`)))
  }
}
