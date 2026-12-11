import type { ComponentAdapter } from '../core/framework.ts'

/*
React and Preact: an `EventCalendar` component that renders <FullCalendar> with the theme's options as
its props, and a `Scheduler` that renders `EventCalendar` with the resource views' options
(src/prepare/writers/jsx.ts writes them)
*/
export const reactAdapter = createJsxAdapter('react')
export const preactAdapter = createJsxAdapter('preact')

function createJsxAdapter(name: 'react' | 'preact'): ComponentAdapter {
  return {
    name,
    packageName: `@fullcalendar/${name}`,
    stylings: ['tailwind', 'css', 'css-modules'],

    getComponents(options) {
      const extension = options.typescript ? 'tsx' : 'jsx'
      const eventCalendar = { from: 'FullCalendar', to: 'EventCalendar', file: `EventCalendar.${extension}`, importKind: 'named' as const }
      const scheduler = { from: 'FullCalendar', to: 'Scheduler', file: `Scheduler.${extension}`, importKind: 'named' as const }
      return options.scheduler ? [scheduler, eventCalendar] : [eventCalendar]
    },

    getRenderStep(components, out) {
      const [main, other] = components
      return `Render <${main.to}> from ${out}/${main.file} in place of <FullCalendar>, with the same props, ` +
        'and take the stock theme out of `plugins`' +
        (other ? ` (or <${other.to}>, from ${out}/${other.file}, where no resource view is used)` : '')
    },
  }
}
