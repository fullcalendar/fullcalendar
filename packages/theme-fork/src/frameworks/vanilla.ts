import type { ComponentAdapter } from '../core/framework.ts'

/*
Vanilla JS: no components, so the fork is the theme's plugins themselves, in event-calendar.ts and, with
the scheduler, scheduler.ts (src/prepare/writers/vanilla.ts writes them). An app passes both, in order
*/
export const vanillaAdapter: ComponentAdapter = {
  name: 'vanilla',
  packageName: 'fullcalendar',
  stylings: ['tailwind', 'css', 'css-modules'],

  getComponents(options) {
    const extension = options.typescript ? 'ts' : 'js'
    const eventCalendar = { from: 'themePlugin', to: 'eventCalendarTheme', file: `event-calendar.${extension}`, importKind: 'default' as const }
    const scheduler = { from: 'themePlugin', to: 'schedulerTheme', file: `scheduler.${extension}`, importKind: 'default' as const }
    return options.scheduler ? [eventCalendar, scheduler] : [eventCalendar]
  },

  getRenderStep(components, out) {
    const [main, other] = components
    if (other) {
      return `Import ${main.to} from ${out}/${main.file} and ${other.to} from ${out}/${other.file}, and ` +
        `pass them in \`plugins\`, in that order, in place of the stock theme (${other.to} only where a ` +
        'resource view is used)'
    }
    return `Import ${main.to} from ${out}/${main.file}, and pass it in \`plugins\` in place of the stock theme`
  },
}
