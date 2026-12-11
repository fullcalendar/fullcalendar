import { parse } from '@babel/parser'
import { describe, expect, it } from 'vitest'
import { type Combo, comboName, fork, getCombos, splitFile } from './lib.ts'

describe('every theme, framework, styling, scheduler and language', () => {
  for (const combo of getCombos()) {
    it(comboName(combo), () => {
      const result = fork(combo)
      const names = Object.keys(result.files)
      const expected = getComponentFiles(combo)
      if (combo.styling === 'css') {
        expected.push('theme.css')
      } else if (combo.styling === 'css-modules') {
        expected.push('theme.module.css')
      }
      expected.push('palette.css')

      expect(names.sort()).toEqual(expected.sort())
      expect(result.warnings).toEqual([])

      for (const [name, text] of Object.entries(result.files)) {
        expect(text, name).toMatch(/^(\/\/ |\/\*\n|<!--\n)Forked from /)
        expect(text, name).toContain('Command: ')
        expect(text, `${name}: trailing whitespace`).not.toMatch(/[ \t]$/m)
        expect(text, `${name}: a run of blank lines`).not.toMatch(/\n\n\n/)
        // after a `{` there may be one, before a section comment, as in the stock source
        expect(text, `${name}: a blank line after an opening bracket or parenthesis`).not.toMatch(/[[(]\n\n/)
        expect(text, `${name}: ends with one newline`).toMatch(/[^\n]\n$/)
        expect(text, `${name}: a comma alone on a line`).not.toMatch(/^\s*,\s*$/m)
        for (const line of text.split('\n')) {
          if (/^\s*-{10,} \*\/$/.test(line)) {
            expect(line.length, `${name}: a section heading past 100 columns`).toBeLessThanOrEqual(100)
          }
        }
        expect(text, `${name}: the stock source's imports`).not.toMatch(/from '\.\.\//)
      }

      for (const [name, file] of Object.entries(result.files)) {
        const text = file.replace(/^(\/\/.*\n)+/, '').replace(/^<!--\n[\s\S]*?\n-->\n/, '') // without the header
        if (!name.endsWith('.css')) {
          expect(text, `${name}: an empty class string`).not.toMatch(/(['"`])\1/)
          expect(text, `${name}: an empty class attribute`).not.toMatch(/\sclass=""/)
          const { scripts, markup } = splitFile(name, text)
          for (const script of scripts) {
            expect(script.typescript, name).toBe(combo.typescript)
            if (!combo.typescript) {
              // TypeScript syntax would make the parse fail
              expect(() => parse(script.code, { sourceType: 'module', plugins: script.jsx ? ['jsx'] : [] }), name).not.toThrow()
              expect(script.code, name).not.toMatch(/import type|\{ type /)
            }
          }
          if (markup) {
            expect(markup, `${name}: markup indented by two`).not.toMatch(/^( {2})* [^ ]/m)
            // the theme's slots aren't left out for an app's option of the same name
            expect(markup, `${name}: a slot guarded by an option`).not.toMatch(/<template v-if="options\?\.\w+ === undefined"/)
          }
          if (!combo.scheduler) {
            expect(text, name).not.toMatch(/\bresource[A-Z]|timeline|scheduler/i)
          }
        }
      }
    })
  }
})

/*
Vue's and Angular's button icons: each <svg> has its classes inline, the theme's icon class by name and
a condition on the button's name for the rest, and no table of them by button. Angular joins them with
joinClassNames, which the EventCalendar component imports and exposes to its template, and only it
*/
describe('Vue and Angular button icons', () => {
  for (const combo of getCombos().filter((combo) => combo.framework === 'vue3' || combo.framework === 'angular')) {
    it(comboName(combo), () => {
      const result = fork(combo)
      for (const [name, text] of Object.entries(result.files)) {
        expect(text, name).not.toContain('buttonIconClasses')
      }

      const isVue = combo.framework === 'vue3'
      const markup = isVue ? result.files['EventCalendar.vue'] : result.files['event-calendar.component.html']
      const block = markup.match(isVue
        ? /#buttonIconContent="\{ name \}">\n[\s\S]*?\n {4}<\/template>/
        : /<ng-template #themeButtonIcon let-arg>\n[\s\S]*?\n {2}<\/ng-template>/)![0]
      const name = isVue ? 'name' : 'arg.name'
      const iconClass = combo.theme === 'classic' ? 'buttonIconClass' : 'secondaryButtonIconClass'
      const bound = [...block.matchAll(/\s(?::class|\[class\])="([^"]*)"/g)].map((match) => match[1])
      expect(bound).toHaveLength(isVue ? 3 : 2) // Vue's last is the app's own iconClass

      for (const [i, button] of ['prev', 'prevYear'].entries()) {
        expect(bound[i]).toMatch(isVue
          ? new RegExp(`^\\[\\n +${iconClass},\\n +${name} === '${button}'\\n +\\? .+\\n +: .+,\\n +\\]$`)
          : new RegExp(`^joinClassNames\\(\\n +${iconClass},\\n +${name} === '${button}'\\n +\\? '.+'\\n +: '.+'\\n +\\)$`))
      }
      if (isVue) {
        expect(bound[2]).toBe('options.buttons[name].iconClass')
      } else {
        const component = result.files['event-calendar.component.ts']
        expect(component).toMatch(/^import \{[^}]*\bjoinClassNames,[^}]*\} from '@fullcalendar\/angular'$/m)
        expect(component).toContain('\n  protected readonly joinClassNames = joinClassNames\n')
        if (combo.scheduler) {
          expect(result.files['scheduler.component.ts']).not.toContain('protected readonly joinClassNames')
        }
        // the icon buttons return the theme's template: the fork takes no templates from the app
        expect(component.match(/iconContent: \(\) => this\.themeButtonIcon,?\n/g)?.length).toBe(4)
        for (const [fileName, text] of Object.entries(result.files)) {
          expect(text, fileName).not.toMatch(/ContentChild|TEMPLATE_NAMES|TemplateName|templateOptions|OnInit|buttonIconTemplate|\[templates\]|this\.templates/)
        }
      }
      if (combo.styling === 'css-modules') {
        expect(bound[0]).toContain('styles.')
      }
    })
  }
})

/*
A Vue fork's EventCalendar passes its slots on to <FullCalendar>, which is how Scheduler.vue's own
slots reach it, with or without the scheduler, so the file is the same; the Scheduler passes none on,
and nothing forwards by name
*/
describe('Vue\'s slots from the Scheduler', () => {
  const LOOP = [
    '    <!-- the slots this component is given, passed on to <FullCalendar> -->',
    '    <template v-for="(_, slotName) in $slots" #[slotName]="slotProps">',
    '      <slot :name="slotName" v-bind="slotProps" />',
    '    </template>',
    '  </FullCalendar>',
  ].join('\n')

  for (const combo of getCombos({ framework: 'vue3' })) {
    it(comboName(combo), () => {
      const result = fork(combo)
      const eventCalendar = result.files['EventCalendar.vue']
      expect(eventCalendar, 'the loop, last in the template').toContain(LOOP)
      expect(eventCalendar.match(/\$slots/g)?.length).toBe(1)
      for (const [fileName, text] of Object.entries(result.files)) {
        expect(text, fileName).not.toMatch(/v-if="\$slots\./)
      }
      if (combo.scheduler) {
        expect(result.files['Scheduler.vue']).not.toMatch(/<slot\b|\$slots/)
      }
    })
  }
})

/*
A fork without the scheduler writes the same files as one with it, but for the command that wrote them
and the scheduler's own files: the event calendar exports what the Scheduler would import either way.
Only the stylesheet keeps just the rules its classes use
*/
describe('with and without the scheduler', () => {
  for (const combo of getCombos({ scheduler: true })) {
    it(comboName(combo).replace(/-scheduler(?=-)/, ''), () => {
      const withScheduler = fork(combo).files
      const without = fork({ ...combo, scheduler: false }).files
      for (const [name, text] of Object.entries(without)) {
        if (name !== 'theme.css' && name !== 'theme.module.css') {
          const withoutCommand = (file: string) => file.replace(/^(\/\/ )?Command: .*$/m, '')
          expect(withoutCommand(text), name).toBe(withoutCommand(withScheduler[name]))
        }
      }
    })
  }
})

function getComponentFiles(combo: Combo): string[] {
  const ext = combo.typescript ? 'ts' : 'js'
  switch (combo.framework) {
    case 'vanilla':
      return [`event-calendar.${ext}`, ...(combo.scheduler ? [`scheduler.${ext}`] : [])]
    case 'vue3':
      return ['EventCalendar.vue', ...(combo.scheduler ? ['Scheduler.vue'] : [])]
    case 'angular':
      return [
        'event-calendar.component.ts',
        'event-calendar.component.html',
        ...(combo.scheduler ? ['scheduler.component.ts', 'scheduler.component.html'] : []),
      ]
    default:
      return [`EventCalendar.${ext}x`, ...(combo.scheduler ? [`Scheduler.${ext}x`] : [])]
  }
}

/*
Every fork of a framework reads the same templates (src/core/fork-file.ts), so a fork that changed them
would change the forks after it
*/
describe('the templates a fork reads', () => {
  it('are left as they were', () => {
    for (const combo of getCombos({ scheduler: true, typescript: true })) {
      const first = fork(combo)
      fork({ ...combo, scheduler: false })
      expect(fork(combo)).toEqual(first)
    }
  })
})
