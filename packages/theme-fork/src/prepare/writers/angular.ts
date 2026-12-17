import { fitWidth, indent, joinSections } from '../../core/text.ts'
import { angularAdapter } from '../../frameworks/angular.ts'
import { formatObjectEntries } from '../entries.ts'
import { getTemplateName } from '../fragment.ts'
import { MERGE_COMMENT, getComponentImports, getMergedKeys, getViewsEntry } from './components.ts'
import { addImport, formatImport, formatImports } from './imports.ts'
import type { ForkPieces, ForkWriter, ImportedName, ModulePieces } from './writer.ts'

const PACKAGE_NAME = '@fullcalendar/angular'
const SCHEDULER_PACKAGE_NAME = '@fullcalendar/angular-scheduler'
const MARKUP_INDENT = '  ' // the <ng-template>s, inside the calendar's tag

/*
Angular: an `EventCalendarComponent` and a `SchedulerComponent` that renders it, each a .ts file and a
.html template, always TypeScript. The theme's options are the component's `themeOptions`, with the
app's `[options]` merged over them as components.ts says. Its content markup is
`<ng-template>`s in the component's template, read with `@ViewChild` and returned by the theme's
content options (FORK-CLI.md, section 2). The fork takes no templates from the app: a calendar's
content is all in the fork, edited there. An app can still give a content option, as any other
option.
*/
export const angularWriter: ForkWriter = {
  adapter: angularAdapter,
  contentFragment: 'angular',
  markupIndent: MARKUP_INDENT,

  writeFiles(pieces) {
    const files: Record<string, string> = {}
    files['event-calendar.component.ts'] = writeClass(pieces, pieces.eventCalendar, false)
    files['event-calendar.component.html'] = writeTemplate(pieces.eventCalendar, false)
    if (pieces.scheduler) {
      files['scheduler.component.ts'] = writeClass(pieces, pieces.scheduler, true)
      files['scheduler.component.html'] = writeTemplate(pieces.scheduler, true)
    }
    return files
  },
}

function writeClass(pieces: ForkPieces, module: ModulePieces, isScheduler: boolean): string {
  const className = isScheduler ? 'SchedulerComponent' : 'EventCalendarComponent'
  const options = pieces.options

  // imports

  const angularImports: ImportedName[] = [
    { name: 'DoCheck', isType: true, source: '@angular/core' },
    { name: 'Component', isType: false, source: '@angular/core' },
    { name: 'Input', isType: false, source: '@angular/core' },
  ]
  const templateRefs = module.markup.map((unit) => getTemplateName(unit.key))
  if (templateRefs.length) {
    angularImports.push({ name: 'TemplateRef', isType: false, source: '@angular/core' })
  }
  angularImports.push({ name: 'ViewChild', isType: false, source: '@angular/core' })
  if (!isScheduler) {
    angularImports.push({ name: 'ViewEncapsulation', isType: false, source: '@angular/core' })
  }

  const imports = getComponentImports(module, PACKAGE_NAME)
  addImport(imports, { name: 'CalendarOptions', isType: true, source: PACKAGE_NAME })
  if (module.viewEntries.length) {
    addImport(imports, { name: 'ViewOptions', isType: true, source: PACKAGE_NAME })
  }
  addImport(imports, { name: 'CalendarApi', isType: true, source: PACKAGE_NAME })
  if (!isScheduler) {
    addImport(imports, { name: 'FullCalendarComponent', isType: false, source: PACKAGE_NAME })
    addImport(imports, { name: 'FullCalendarModule', isType: false, source: PACKAGE_NAME })
  }

  const importLines = [
    ...formatImports(angularImports, null, '@angular/core'),
    ...formatImports(imports, null, PACKAGE_NAME),
  ]
  if (isScheduler) {
    importLines.push(`import type {} from '${SCHEDULER_PACKAGE_NAME}' // the resource options' types`)
    importLines.push(formatImport(
      'import',
      null,
      ['EventCalendarComponent', ...module.fromEventCalendar],
      './event-calendar.component',
    ))
  }

  // the component

  const decorator = isScheduler
    ? [
        '@Component({',
        '  selector: \'scheduler\',',
        '  standalone: true,',
        '  imports: [EventCalendarComponent],',
        '  templateUrl: \'./scheduler.component.html\',',
        '})',
      ]
    : [
        '@Component({',
        '  selector: \'event-calendar\',',
        '  standalone: true,',
        '  imports: [FullCalendarModule],',
        '  templateUrl: \'./event-calendar.component.html\',',
        options.styling === 'css'
          ? '  styleUrls: [\'./theme.css\', \'./palette.css\'],'
          : '  styleUrl: \'./palette.css\',',
        '  // unscoped, since the calendar renders most of its elements outside this component\'s view',
        '  encapsulation: ViewEncapsulation.None,',
        '})',
      ]

  const htmlFile = isScheduler ? 'scheduler.component.html' : 'event-calendar.component.html'
  const contentLine = module.markup.length
    ? [`The ${isScheduler ? 'resource views\' ' : ''}content is the <ng-template>s in ${htmlFile}: edit it there.`]
    : []
  const comment = isScheduler
    ? [
        '/*',
        'Renders <event-calendar> with the resource views\' options and content, and takes the same inputs,',
        'and `resources`, merging `views` the same way.',
        ...contentLine,
        '*/',
      ]
    : [
        '/*',
        'Renders <full-calendar> with the theme\'s options and content and takes the same inputs.',
        ...MERGE_COMMENT,
        ...contentLine,
        '*/',
      ]

  const members: string[] = []

  members.push([
    '@Input() options?: CalendarOptions',
    '@Input() deepChangeDetection?: boolean',
    '@Input() events?: CalendarOptions[\'events\'] | null',
    '@Input() eventSources?: CalendarOptions[\'eventSources\'] | null',
    ...(isScheduler ? ['@Input() resources?: CalendarOptions[\'resources\'] | null'] : []),
  ].join('\n'))

  if (templateRefs.length) {
    members.push([
      '// the theme\'s content markup, from the template',
      ...templateRefs.map((name) => `@ViewChild('${name}', { static: true }) ${name}!: TemplateRef<unknown>`),
    ].join('\n'))
  }

  const inner = isScheduler ? 'EventCalendarComponent' : 'FullCalendarComponent'
  members.push(`@ViewChild(${inner}, { static: true }) private calendar!: ${inner}`)

  const merged = getMergedKeys(module)
  const cached = merged.filter((key) => key !== 'scopeClass')
  members.push([
    'protected calendarOptions: CalendarOptions = {}',
    ...(merged.includes('className')
      ? ["private appClassName?: CalendarOptions['className']", "private className?: CalendarOptions['className']"]
      : []),
    ...(merged.includes('buttons')
      ? ['private appButtons?: CalendarOptions[\'buttons\']', 'private buttons?: CalendarOptions[\'buttons\']']
      : []),
    ...(merged.includes('views')
      ? ['private appViews?: CalendarOptions[\'views\']', 'private views?: Record<string, ViewOptions>']
      : []),
  ].join('\n'))

  const themeEntries = module.entries.slice()
  if (module.viewEntries.length) {
    themeEntries.push(getViewsEntry(['{', formatObjectEntries(module.viewEntries, '  '), '}'].join('\n')))
  }
  members.push([
    `// The theme's options${module.markup.length ? ', with its content from the templates' : ''}. ngDoCheck merges the app's over them`,
    'private readonly themeOptions: CalendarOptions = {',
    formatObjectEntries(themeEntries, '  '),
    '}',
  ].join('\n'))

  members.push([
    '// the calendar\'s API, as with <full-calendar>',
    'getApi(): CalendarApi {',
    '  return this.calendar.getApi()',
    '}',
  ].join('\n'))

  const destructured = `{ ${[...merged, '...options'].join(', ')} }`
  members.push([
    'ngDoCheck(): void {',
    `  const ${destructured} = this.options ?? {}`,
    ...(cached.length
      ? ['  // Keep callbacks and objects stable until the corresponding input changes.']
      : []),
    ...(merged.includes('className')
      ? [
          '  if (!this.className || className !== this.appClassName) {',
          '    this.appClassName = className',
          '    const themeClassName = this.themeOptions.className',
          '    this.className = (info) => joinClassNames(',
          "      typeof themeClassName === 'function' ? themeClassName(info) : themeClassName,",
          "      typeof className === 'function' ? className(info) : className,",
          '    )',
          '  }',
        ]
      : []),
    ...(merged.includes('buttons')
      ? [
          '  if (!this.buttons || buttons !== this.appButtons) {',
          '    this.appButtons = buttons',
          '    this.buttons = { ...this.themeOptions.buttons, ...buttons }',
          '  }',
        ]
      : []),
    ...(merged.includes('views')
      ? [
          '  if (!this.views || views !== this.appViews) {',
          '    this.appViews = views',
          '    this.views = { ...views }',
          '    for (const [name, viewOptions] of Object.entries(this.themeOptions.views!)) {',
          '      this.views[name] = { ...viewOptions, ...views?.[name] }',
          '    }',
          '  }',
        ]
      : []),
    '  // The rest is rebuilt on every check, so changes the app makes to its options in place come',
    '  // through. The calendar compares each option with its last value, so only those changes rerender',
    '  this.calendarOptions = {',
    '    ...this.themeOptions,',
    '    ...options,',
    ...(isScheduler ? ['    ...(this.resources && { resources: this.resources }),'] : []),
    ...(merged.includes('scopeClass')
      ? ['    scopeClass: joinClassNames(this.themeOptions.scopeClass, scopeClass),']
      : []),
    ...cached.map((key) => `    ${key}: this.${key},`),
    '  }',
    '}',
  ].join('\n'))

  const helpers = getHelperMembers(module)
  if (helpers) {
    members.push(helpers)
  }

  const component = [
    ...comment,
    ...decorator,
    `export class ${className} implements DoCheck {`,
    indent(members.join('\n\n'), '  '),
    '}',
  ].join('\n')

  // the class body's indentation can push a section heading's dashes past the line width
  return joinSections([
    importLines.join('\n'),
    module.decls,
    component,
    module.functions,
  ]).split('\n').map(fitWidth).join('\n')
}

/*
The content fragment's declarations, as members, since a template reads only its component's members.
So are the theme's own declarations and imports the markup reads directly, ex: joinClassNames.
*/
function getHelperMembers(module: ModulePieces): string {
  const exposed = module.markupReads.map((name) => `protected readonly ${name} = ${name}`)
  let helpers = module.helpers
  if (!helpers && !exposed.length) {
    return ''
  }

  const headingMatch = helpers.match(/^(\/\*[\s\S]*?\*\/)\n\n/)
  const heading = headingMatch ? headingMatch[1] : ''
  helpers = helpers.slice(headingMatch ? headingMatch[0].length : 0)
  if (/^(export |function )/m.test(helpers)) {
    throw new Error('An Angular content fragment declares only consts, which become members')
  }
  helpers = helpers.replace(/^const /gm, 'protected readonly ')

  const text = [
    heading && heading.replace(/-{2,}( \*\/)$/m, (_match, end: string) => '-'.repeat(95) + end),
    exposed.join('\n'),
    helpers,
  ].filter(Boolean).join('\n\n')
  return text
}

function writeTemplate(module: ModulePieces, isScheduler: boolean): string {
  const tag = isScheduler ? 'event-calendar' : 'full-calendar'
  const inputs = ['options', 'deepChangeDetection', 'events', 'eventSources']
    .map((name) => `  [${name}]="${name === 'options' ? 'calendarOptions' : name}"`)
  const markup = module.markup.map((unit) => unit.text).join('\n\n')

  return [
    `<${tag}`,
    ...inputs,
    '>',
    ...(markup ? [indent(markup, MARKUP_INDENT)] : []),
    `</${tag}>`,
  ].join('\n') + '\n'
}
