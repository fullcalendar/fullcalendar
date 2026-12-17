/*
React forks, unedited, rendered after the stock theme in React, each with only its own stylesheets
(lib.ts, `describeRenderCases`). Then the app's props must reach the calendar through the fork.
*/
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { createRef } from 'react'
import { describe, expect, it } from 'vitest'
import FullCalendar, { type CalendarRef, type PluginInput } from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import listPlugin from '@fullcalendar/react/list'
import multiMonthPlugin from '@fullcalendar/react/multimonth'
import resourceTimelinePlugin from '@fullcalendar/react-scheduler/resource-timeline'
import resourceTimeGridPlugin from '@fullcalendar/react-scheduler/resource-timegrid'
import '@fullcalendar/react/skeleton.css'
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

type Component = React.ComponentType<Record<string, unknown>>

const plugins = {
  standard: [dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin],
  scheduler: [resourceTimelinePlugin, resourceTimeGridPlugin],
}

const forks = import.meta.glob<Record<string, Component>>('./.forks/react-*/{Scheduler,EventCalendar}.{tsx,jsx}')

describeRenderCases('react', plugins, async (renderCase, options) => {
  const stockTheme = await getStockPlugin('react', renderCase.theme)
  const component = await loadFork(renderCase.id, renderCase.scheduler ? 'Scheduler' : 'EventCalendar')
  const stock: Side = {
    styles: await getStockStyles(renderCase),
    mount: mountReact(<FullCalendar {...options} plugins={[stockTheme, ...(options.plugins as object[])] as PluginInput[]} />),
  }
  const fork: Side = {
    styles: await getImportedForkStyles(renderCase),
    mount: mountReact(h(component, options)),
  }
  return { stock, fork }
})

describe('the app\'s props, React', () => {
  it('reach the calendar through the fork, replacing the theme\'s content', async () => {
    const component = await loadFork(forwardingCase('react').id, 'Scheduler')
    const ref = createRef<CalendarRef>()
    await checkForwarding(
      'react',
      [...plugins.standard, ...plugins.scheduler],
      (props) => mountReact(h(component, { ...props, ref })),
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

function mountReact(element: React.ReactElement) {
  return (el: HTMLElement) => {
    const root = createRoot(el)
    flushSync(() => root.render(element))
    return () => root.unmount()
  }
}
