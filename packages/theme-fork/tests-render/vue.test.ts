/*
Vue forks, unedited, rendered after the stock theme in Vue, each with only its own stylesheets (lib.ts,
`describeRenderCases`). That checks each theme's hand-written content markup (content.vue) against
its JSX. Then the app's options must join the theme's, a content option among them.
*/
import { type Component, createApp, h } from 'vue'
import { describe, expect, it } from 'vitest'
import FullCalendar from '@fullcalendar/vue3'
import dayGridPlugin from '@fullcalendar/vue3/daygrid'
import timeGridPlugin from '@fullcalendar/vue3/timegrid'
import listPlugin from '@fullcalendar/vue3/list'
import multiMonthPlugin from '@fullcalendar/vue3/multimonth'
import resourceTimelinePlugin from '@fullcalendar/vue3-scheduler/resource-timeline'
import resourceTimeGridPlugin from '@fullcalendar/vue3-scheduler/resource-timegrid'
import '@fullcalendar/vue3/skeleton.css'
import { type RenderCase, getMarkupCase } from './matrix.ts'
import { getStockPlugin } from './stock.ts'
import {
  OPTIONS,
  type Side,
  type StyleToggle,
  combineStyles,
  describeRenderCases,
  getCases,
  disableInjectedStyles,
  getForkStylesheet,
  getStockStyles,
  getTailwindPath,
  injectedStyles,
  inlineStyles,
  partsPlugin,
  queryParts,
  renderAndRead,
  settle,
} from './lib.ts'

const plugins = {
  standard: [dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin],
  scheduler: [resourceTimelinePlugin, resourceTimeGridPlugin],
}
const allPlugins = [partsPlugin, ...plugins.standard, ...plugins.scheduler]

const forks = import.meta.glob<{ default: Component }>('./.forks/vue3-*/{Scheduler,EventCalendar}.vue')

describeRenderCases('vue3', plugins, async (renderCase, options) => {
  const stockTheme = await getStockPlugin('vue3', renderCase.theme)
  const component = await loadFork(renderCase.id, renderCase.scheduler ? 'Scheduler' : 'EventCalendar')
  const stock: Side = {
    styles: await getStockStyles(renderCase),
    mount: mountVue(FullCalendar, { ...options, plugins: [stockTheme, ...(options.plugins as object[])] }),
  }
  const fork: Side = {
    styles: await getForkStyles(renderCase),
    mount: mountVue(component, options),
  }
  return { stock, fork }
})

// test:render renders only Classic's cases: Monarch's Scheduler draws its expanders too
describe('the Scheduler\'s content, Vue', () => {
  it('reaches the calendar through <EventCalendar>, Monarch', async () => {
    const { component, styles } = await loadMarkupCase()
    await renderAndRead(
      styles,
      mountVue(component, { ...OPTIONS, plugins: allPlugins, initialView: 'resourceTimelineWeek' }),
      'vue3-scheduler-content',
      (root) => {
        const expanders = queryParts(root, 'resourceExpander')
        expect(expanders.length).toBeGreaterThan(0)
        for (const expander of expanders) {
          expect(expander.querySelectorAll('svg').length).toBe(1)
        }
      },
    )
  })
})

describe('the app\'s options, Vue', () => {
  it('join the theme\'s, by view', async () => {
    const { component, styles } = await loadMarkupCase()
    await renderAndRead(
      styles,
      mountVue(component, {
        ...OPTIONS,
        plugins: allPlugins,
        initialView: 'resourceTimeGridWeek',
        eventClass: 'app-event',
        views: { resourceTimeGrid: { dayHeaderClass: 'app-view-day-header' } },
      }),
      'vue3-app-options',
      (root) => {
        // the app's options for a view join the theme's for that view
        expect(root.querySelectorAll('.app-view-day-header').length).toBeGreaterThan(0)
        expect(root.querySelectorAll('.fc-monarch-mb-1').length, 'the theme\'s resourceTimeGrid options').toBeGreaterThan(0)
        expect(root.querySelectorAll('.app-event').length).toBeGreaterThan(0)
      },
    )
  })

  it('take a content option, for a part the theme doesn\'t draw', async () => {
    const { component, styles } = await loadMarkupCase()
    await renderAndRead(
      styles,
      mountVue(component, {
        ...OPTIONS,
        plugins: allPlugins,
        initialView: 'resourceTimelineWeek',
        // core renders an option's content: VNodes only come from slots
        eventContent: (info: { event: { title: string } }) => ({ html: `<b class="app-event-content">${info.event.title}</b>` }),
      }),
      'vue3-app-content-option',
      (root) => {
        expect(root.querySelectorAll('.app-event-content').length).toBeGreaterThan(0)
        expect(root.querySelectorAll('button svg').length).toBe(4) // the theme's icons stay
      },
    )
  })

  it('keep their say over the theme\'s icon buttons', async () => {
    const { component, styles } = await loadMarkupCase()
    await renderAndRead(
      styles,
      mountVue(component, {
        ...OPTIONS,
        plugins: allPlugins,
        initialView: 'dayGridMonth',
        headerToolbar: { start: 'prev,next today mine', center: 'title', end: '' },
        buttonDisplay: 'text',
        buttons: { mine: { display: 'icon', iconClass: 'app-icon-class', click() {} } },
      }),
      'vue3-app-buttons',
      (root) => {
        expect(queryParts(root, 'button')[0].textContent).not.toBe('') // `buttonDisplay: 'text'`
        expect(root.querySelectorAll('button svg').length).toBe(0)
        expect(root.querySelectorAll('.app-icon-class').length).toBe(1) // the app's button's icon class
      },
    )
  })
})

/*
A fork's stylesheets come with its component, as `<style src>`s Vite injected; a Tailwind fork's
Tailwind build comes from the app, inlined here
*/
async function getForkStyles(renderCase: RenderCase): Promise<StyleToggle> {
  const injected = injectedStyles(`/.forks/${renderCase.id}/`)
  if (renderCase.styling === 'tailwind') {
    return combineStyles(inlineStyles([await getForkStylesheet(getTailwindPath(renderCase))]), injected)
  }
  return injected
}

async function loadFork(id: string, name: 'Scheduler' | 'EventCalendar'): Promise<Component> {
  const component = (await forks[`./.forks/${id}/${name}.vue`]()).default
  await settle() // the fork's <style>s are injected
  disableInjectedStyles('/.forks/')
  return component
}

// the Monarch fork, which has the most content markup
async function loadMarkupCase() {
  const renderCase = getMarkupCase(getCases('vue3'), 'vue3')
  return { component: await loadFork(renderCase.id, 'Scheduler'), styles: await getForkStyles(renderCase) }
}

function mountVue(component: Component, options: object) {
  return (el: HTMLElement) => {
    const app = createApp({ render: () => h(component, { options }) })
    app.mount(el)
    return () => app.unmount()
  }
}
