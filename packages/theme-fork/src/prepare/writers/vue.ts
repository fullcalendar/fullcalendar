import { indent, joinSections } from '../../core/text.ts'
import { vueAdapter } from '../../frameworks/vue.ts'
import { formatObjectEntries } from '../entries.ts'
import { BUTTON_ICON_KEY } from '../fragment.ts'
import { getComponentEntries, getMergedKeys, needsViewsCast, userVar } from './components.ts'
import { addImport, formatImport, formatImports } from './imports.ts'
import type { ForkPieces, ForkWriter, ImportedName, ModulePieces } from './writer.ts'

const PACKAGE_NAME = '@fullcalendar/vue3'
const SCHEDULER_PACKAGE_NAME = '@fullcalendar/vue3-scheduler'
const MARKUP_INDENT = '    ' // the slots, inside <template> and the calendar's tag

/*
Vue 3: an `EventCalendar.vue` component, and a `Scheduler.vue` one that renders it. Each has two
scripts. The plain `<script>` holds the theme's helpers at module level, so the Scheduler can import
what both use (a `<script setup>` can't export). The `<script setup>` is the component: its options
are the theme's, with the app's `options` after them, merged as components.ts says. The
content markup is slots in the template: a calendar's content is all in the fork, edited there. The
Scheduler draws the resource views' content as slots on <EventCalendar>, which passes the slots it's
given on to <FullCalendar>, with or without the scheduler, so its file is the same either way.
What shows when the app also passes one of the theme's content options is left undefined: as with
the class options, the caller is assumed not to.

With CSS modules, both scripts and the template read the classes from `styles`, the module imported in
the plain `<script>`: `useCssModule()` works only inside `<script setup>`, and the helpers the
Scheduler shares are outside it.
*/
export const vueWriter: ForkWriter = {
  adapter: vueAdapter,
  contentFragment: 'vue',
  markupIndent: MARKUP_INDENT,

  writeFiles(pieces) {
    const files: Record<string, string> = {}
    files['EventCalendar.vue'] = writeComponent(pieces, pieces.eventCalendar, false)
    if (pieces.scheduler) {
      files['Scheduler.vue'] = writeComponent(pieces, pieces.scheduler, true)
    }
    return files
  },
}

function writeComponent(pieces: ForkPieces, module: ModulePieces, isScheduler: boolean): string {
  const { typescript } = pieces.options
  const lang = typescript ? ' lang="ts"' : ''
  const inner = isScheduler ? 'EventCalendar' : 'FullCalendar'

  const merged = getMergedKeys(module)
  const castViews = needsViewsCast(module) && typescript

  // the plain script: the theme's helpers

  const imports = [...module.imports]
  if (typescript) {
    addImport(imports, { name: 'CalendarOptions', isType: true, source: PACKAGE_NAME })
    if (castViews) {
      addImport(imports, { name: 'ViewOptions', isType: true, source: PACKAGE_NAME })
    }
  }
  const importLines = formatImports(imports, null, PACKAGE_NAME)
  if (isScheduler && typescript) {
    importLines.push(`import type {} from '${SCHEDULER_PACKAGE_NAME}' // the resource options' types`)
  }
  if (module.fromEventCalendar.length) {
    importLines.push(formatImport('import', null, module.fromEventCalendar, './EventCalendar.vue'))
  }

  const themeScript = joinSections([
    importLines.join('\n'),
    module.decls,
    module.functions,
    module.helpers,
  ])

  // the setup script: the component

  const setupImports: ImportedName[] = [
    { name: 'computed', isType: false, source: 'vue' },
    { name: 'ref', isType: false, source: 'vue' },
  ]
  const setupLines = [
    isScheduler ? 'import EventCalendar from \'./EventCalendar.vue\'' : `import FullCalendar from '${PACKAGE_NAME}'`,
    ...formatImports(setupImports, null, 'vue'),
  ]
  const contentLine = module.markup.length
    ? [`The ${isScheduler ? 'resource views\' ' : ''}content is the slots in this component's template: edit it there.`]
    : []
  const comment = isScheduler
    ? [
        '/*',
        'Renders <EventCalendar> with the resource views\' options and content, and takes the same props,',
        'merging `views` the same way.',
        ...contentLine,
        '*/',
      ]
    : [
        '/*',
        'Renders <FullCalendar> with the theme\'s options and content, and takes the same props, `getApi()`',
        'included. The app\'s options go after the theme\'s, so they replace them, except `buttons` and',
        '`views`, which are merged one level deep: by button, and by view.',
        ...contentLine,
        '*/',
      ]
  const destructured = `{ ${[...merged.map((key) => `${key}: ${userVar(key)}`), '...restOptions'].join(', ')} }`
  const setupScript = [
    setupLines.join('\n'),
    '',
    ...comment,
    typescript
      ? 'const props = defineProps<{ options?: CalendarOptions }>()'
      : 'const props = defineProps({\n  options: Object,\n})',
    '',
    `const calendarOptions = computed${typescript ? '<CalendarOptions>' : ''}(() => {`,
    `  const ${destructured} = props.options ?? {}`,
    ...(module.markup.some((unit) => unit.key === BUTTON_ICON_KEY)
      ? [
          '  // the theme\'s icon buttons show their icons, as with the stock theme, unless the app sets',
          '  // `buttonDisplay`',
          '  const { buttonDisplay } = restOptions',
          '  const iconDisplay = (buttonDisplay && buttonDisplay !== \'auto\') ? buttonDisplay : \'icon\'',
          '',
        ]
      : []),
    '  return {',
    formatObjectEntries(getComponentEntries(module, castViews), '    '),
    '    ...restOptions,',
    '  }',
    '})',
    '',
    `const calendar = ref${typescript ? `<InstanceType<typeof ${inner}>>` : ''}()`,
    '',
    'defineExpose({',
    `  getApi: () => calendar.value${typescript ? '!' : ''}.getApi(),`,
    '})',
  ].join('\n')

  // the template

  const slots = module.markup.map((unit) => {
    let text = unit.text
    if (unit.key === BUTTON_ICON_KEY) {
      // the slot fills every icon button, so it draws the app's own buttons' icon classes too
      text = text.replace(/\n<\/template>$/, [
        '',
        '  <span',
        '    v-else-if="options?.buttons?.[name]?.iconClass"',
        '    :class="options.buttons[name].iconClass"',
        '  ></span>',
        '</template>',
      ].join('\n'))
    }
    return text
  })
  // the Scheduler draws the resource views' content as slots on this component, which reach
  // <FullCalendar> only by passing through it. A fork without the Scheduler keeps the loop too, so
  // its EventCalendar.vue is the same file
  if (!isScheduler) {
    slots.push([
      '<!-- the slots this component is given, passed on to <FullCalendar> -->',
      '<template v-for="(_, slotName) in $slots" #[slotName]="slotProps">',
      '  <slot :name="slotName" v-bind="slotProps" />',
      '</template>',
    ].join('\n'))
  }
  const template = [
    '<template>',
    `  <${inner} ref="calendar" :options="calendarOptions">`,
    indent(slots.join('\n\n'), MARKUP_INDENT),
    `  </${inner}>`,
    '</template>',
  ].join('\n')

  const styles: string[] = []
  if (!isScheduler) {
    if (pieces.options.styling === 'css') {
      styles.push('<style src="./theme.css"></style>')
    }
    styles.push('<style src="./palette.css"></style>')
  }

  return [
    `<script${lang}>\n${themeScript}</script>`,
    `<script setup${lang}>\n${setupScript}\n</script>`,
    template,
    ...(styles.length ? [styles.join('\n')] : []),
  ].join('\n\n') + '\n'
}
