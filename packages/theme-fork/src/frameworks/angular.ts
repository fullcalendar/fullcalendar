import type { ComponentAdapter } from '../core/framework.ts'

/*
Angular: an `EventCalendarComponent` and a `SchedulerComponent` that renders it, each a .ts file and a
.html template with its content markup, always TypeScript (src/prepare/writers/angular.ts writes them)
*/
export const angularAdapter: ComponentAdapter = {
  name: 'angular',
  packageName: '@fullcalendar/angular',
  stylings: ['tailwind', 'css'], // CSS modules aren't an Angular habit (FORK-CLI.md, "Writes by framework")
  typescriptOnly: true,
  stylesInComponent: true,
  stockStylesheetsIn: 'your global stylesheet, src/styles.css (or angular.json\'s `styles`)',

  getComponents(options) {
    const eventCalendar = { from: 'FullCalendarModule', to: 'EventCalendarComponent', file: 'event-calendar.component.ts', importKind: 'named' as const }
    const scheduler = { from: 'FullCalendarModule', to: 'SchedulerComponent', file: 'scheduler.component.ts', importKind: 'named' as const }
    return options.scheduler ? [scheduler, eventCalendar] : [eventCalendar]
  },

  getRenderStep(components, out) {
    const [main, other] = components
    const tag = (name: string) => (name === 'SchedulerComponent' ? 'scheduler' : 'event-calendar')
    return `Render <${tag(main.to)}> in place of <full-calendar>, with the same inputs, ` +
      `importing ${main.to} from ${out}/${main.file.replace(/\.ts$/, '')} in place of FullCalendarModule, ` +
      'and take the stock theme out of `plugins`' +
      (other ? ` (or <${tag(other.to)}>, ${other.to}, where no resource view is used)` : '')
  },

  getContentStep(components, out) {
    const scheduler = components.find((component) => component.to === 'SchedulerComponent')
    return `Move any <ng-template>s you had inside <full-calendar> into ${out}/event-calendar.component.html` +
      (scheduler ? ` (or ${out}/scheduler.component.html, for the resource views' content)` : '') +
      `: the fork's ${scheduler ? 'components take' : 'component takes'} none`
  },
}
