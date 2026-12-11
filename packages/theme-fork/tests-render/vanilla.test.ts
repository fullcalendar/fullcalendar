/*
Vanilla forks, unedited: the theme's plugin modules, rendered after the stock theme's plugin, each
with only its own stylesheets (lib.ts, `describeRenderCases`). Then the app's options must reach the
calendar beside the fork's plugins.
*/
import { Calendar } from 'fullcalendar'
import { describe, it } from 'vitest'
import dayGridPlugin from 'fullcalendar/daygrid'
import timeGridPlugin from 'fullcalendar/timegrid'
import listPlugin from 'fullcalendar/list'
import multiMonthPlugin from 'fullcalendar/multimonth'
import resourceTimelinePlugin from 'fullcalendar-scheduler/resource-timeline'
import resourceTimeGridPlugin from 'fullcalendar-scheduler/resource-timegrid'
import 'fullcalendar/skeleton.css'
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

const plugins = {
  standard: [dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin],
  scheduler: [resourceTimelinePlugin, resourceTimeGridPlugin],
}

const forks = import.meta.glob<{ default: object }>('./.forks/vanilla-*/{scheduler,event-calendar}.{ts,js}')

describeRenderCases('vanilla', plugins, async (renderCase, options) => {
  const stockTheme = await getStockPlugin('vanilla', renderCase.theme)
  const themePlugins = await loadFork(renderCase.id, renderCase.scheduler)
  const stock: Side = {
    styles: await getStockStyles(renderCase),
    mount: mountVanilla({ ...options, plugins: [stockTheme, ...(options.plugins as object[])] }),
  }
  const fork: Side = {
    styles: await getImportedForkStyles(renderCase),
    mount: mountVanilla({ ...options, plugins: [...themePlugins, ...(options.plugins as object[])] }),
  }
  return { stock, fork }
})

describe('the app\'s options, vanilla', () => {
  it('reach the calendar beside the fork\'s plugins, replacing the theme\'s content', async () => {
    const themePlugins = await loadFork(forwardingCase('vanilla').id, true)
    await checkForwarding('vanilla', [...plugins.standard, ...plugins.scheduler], (options) => mountVanilla({
      ...options,
      plugins: [...themePlugins, ...(options.plugins as object[])],
    }))
  })
})

/*
The fork's plugins, as the wiring says to pass them: eventCalendarTheme, then schedulerTheme
*/
async function loadFork(id: string, scheduler: boolean): Promise<object[]> {
  const load = (name: string) => (forks[`./.forks/${id}/${name}.ts`] || forks[`./.forks/${id}/${name}.js`])()
  const plugins = [(await load('event-calendar')).default]
  if (scheduler) {
    plugins.push((await load('scheduler')).default)
  }
  await settle() // a CSS module's <style> is injected
  disableInjectedStyles('/.forks/')
  return plugins
}

function mountVanilla(options: Record<string, unknown>) {
  return (el: HTMLElement) => {
    const calendar = new Calendar(el, options)
    calendar.render()
    return () => calendar.destroy()
  }
}
