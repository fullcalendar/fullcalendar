/*
Preact forks, unedited, rendered after the stock theme in Preact, each with only its own stylesheets
(lib.ts, `describeRenderCases`). Then the app's props must reach the calendar through the fork. JSX
here and in the forks is Preact's (vitest.render.config.ts).
*/
/** @jsxImportSource preact */
import { type ComponentType, type VNode, createRef, render } from 'preact'
import { version as preactVersion } from 'preact/package.json'
import { describe, expect, it } from 'vitest'
import FullCalendar, { type CalendarRef, type PluginInput } from '@fullcalendar/preact'
import dayGridPlugin from '@fullcalendar/preact/daygrid'
import timeGridPlugin from '@fullcalendar/preact/timegrid'
import listPlugin from '@fullcalendar/preact/list'
import multiMonthPlugin from '@fullcalendar/preact/multimonth'
import resourceTimelinePlugin from '@fullcalendar/preact-scheduler/resource-timeline'
import resourceTimeGridPlugin from '@fullcalendar/preact-scheduler/resource-timegrid'
import '@fullcalendar/preact/skeleton.css'
import { getStockPlugin } from './stock.ts'
import { checkForwarding, forwardingCase } from './forwarding.ts'
import {
  type Side,
  describeRenderCases,
  disableInjectedStyles,
  getImportedForkStyles,
  getStockStyles,
  settle,
} from './lib.ts'

declare const __PREACT_MAJOR__: number

type Component = ComponentType<Record<string, unknown>>

const plugins = {
  standard: [dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin],
  scheduler: [resourceTimelinePlugin, resourceTimeGridPlugin],
}

const forks = import.meta.glob<Record<string, Component>>('./.forks/preact-*/{Scheduler,EventCalendar}.{tsx,jsx}')

// Catch a missing alias before both CI runs silently test the same Preact version.
it('loads the requested Preact major', () => {
  expect(parseInt(preactVersion, 10)).toBe(__PREACT_MAJOR__)
})

describeRenderCases('preact', plugins, async (renderCase, options) => {
  const stockTheme = await getStockPlugin('preact', renderCase.theme)
  const component = await loadFork(renderCase.id, renderCase.scheduler ? 'Scheduler' : 'EventCalendar')
  const stock: Side = {
    styles: await getStockStyles(renderCase),
    mount: mountPreact(<FullCalendar {...options} plugins={[stockTheme, ...(options.plugins as object[])] as PluginInput[]} />),
  }
  const fork: Side = {
    styles: await getImportedForkStyles(renderCase),
    mount: mountPreact(h(component, options)),
  }
  return { stock, fork }
})

describe('the app\'s props, Preact', () => {
  it('reach the calendar through the fork, replacing the theme\'s content', async () => {
    const component = await loadFork(forwardingCase('preact').id, 'Scheduler')
    const ref = createRef<CalendarRef>()
    await checkForwarding(
      'preact',
      [...plugins.standard, ...plugins.scheduler],
      (props) => mountPreact(h(component, { ...props, ref })),
      () => expect(ref.current?.getApi().view.type, 'the ref').toBe('resourceTimelineWeek'),
    )
  })
})

async function loadFork(id: string, name: 'Scheduler' | 'EventCalendar'): Promise<Component> {
  const load = forks[`./.forks/${id}/${name}.tsx`] || forks[`./.forks/${id}/${name}.jsx`]
  const module = await load()
  await settle() // a CSS module's <style> is injected
  disableInjectedStyles('/.forks/')
  return module[name]
}

function h(component: Component, props: Record<string, unknown>) {
  const Component = component
  return <Component {...props} />
}

function mountPreact(element: VNode) {
  return (el: HTMLElement) => {
    render(element, el)
    return () => render(null, el)
  }
}
