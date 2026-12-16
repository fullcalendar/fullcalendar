import type { ComponentAdapter } from '../core/framework.ts'

/*
Vue 3: an `EventCalendar.vue` component, and a `Scheduler.vue` one that renders it, their content markup
slots in their templates (src/prepare/writers/vue.ts writes them)
*/
export const vueAdapter: ComponentAdapter = {
  name: 'vue3',
  packageName: '@fullcalendar/vue3',
  stylings: ['tailwind', 'css', 'css-modules'],
  stylesInComponent: true,

  getComponents(options) {
    const eventCalendar = { from: 'FullCalendar', to: 'EventCalendar', file: 'EventCalendar.vue', importKind: 'default' as const }
    const scheduler = { from: 'FullCalendar', to: 'Scheduler', file: 'Scheduler.vue', importKind: 'default' as const }
    return options.scheduler ? [scheduler, eventCalendar] : [eventCalendar]
  },

  getRenderStep(components, out) {
    const [main, other] = components
    return `Render <${main.to}> from ${out}/${main.file} in place of <FullCalendar>, with the same ` +
      '`options`, and take the stock theme out of `plugins`' +
      (other ? ` (or <${other.to}>, from ${out}/${other.file}, where no resource view is used)` : '')
  },

  getContentStep(components, out) {
    const scheduler = components.find((component) => component.to === 'Scheduler')
    return 'Keep your slots on <EventCalendar>, which forwards them to <FullCalendar>' +
      (scheduler
        ? `. To pass slots to <Scheduler>, copy the $slots loop from ${out}/EventCalendar.vue into ${out}/${scheduler.file}, ` +
          'after the existing slots inside <EventCalendar>'
        : '')
  },
}
