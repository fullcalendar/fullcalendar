/*
Angular forks, unedited and compiled with ngc, rendered after the stock theme in Angular, each with only
its own stylesheets (lib.ts, `describeRenderCases`), Angular's own wrapper elements aside. That checks
each theme's hand-written content markup (content.angular.html) against its JSX. Then the app's content
options, one of them returning its own template, must replace the fork's content.
*/
import '@angular/compiler' // the connector is compiled in partial mode, so it's linked at runtime
import { type ApplicationRef, type Type, createComponent, getDebugNode, provideZonelessChangeDetection } from '@angular/core'
import { createApplication } from '@angular/platform-browser'
import { describe, expect, it } from 'vitest'
import dayGridPlugin from 'fullcalendar/daygrid'
import timeGridPlugin from 'fullcalendar/timegrid'
import listPlugin from 'fullcalendar/list'
import multiMonthPlugin from 'fullcalendar/multimonth'
import resourceTimelinePlugin from 'fullcalendar-scheduler/resource-timeline'
import resourceTimeGridPlugin from 'fullcalendar-scheduler/resource-timegrid'
// fullcalendar renders the calendar, so its skeleton.css matches the class names, whether the
// workspace's packages were built for development (readable class names) or production (hashed)
import 'fullcalendar/skeleton.css'
import * as hosts from '#angular-hosts'
import { type RenderCase, getMarkupCase } from './matrix.ts'
import { getStockPlugin } from './stock.ts'
import { getContentClassNames } from './forwarding.ts'
import {
  OPTIONS,
  type Side,
  type StyleToggle,
  describeRenderCases,
  getCases,
  getForkStylesheet,
  getStockStyles,
  getTailwindPath,
  inlineStyles,
  partsPlugin,
  queryParts,
  renderAndRead,
} from './lib.ts'

const plugins = {
  standard: [dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin],
  scheduler: [resourceTimelinePlugin, resourceTimeGridPlugin],
}
const allPlugins = [partsPlugin, ...plugins.standard, ...plugins.scheduler]

let appPromise: Promise<ApplicationRef> | undefined

describeRenderCases('angular', plugins, async (renderCase, options) => {
  const stockTheme = await getStockPlugin('angular', renderCase.theme)
  const stock: Side = {
    styles: checkNoForkStyles(renderCase, await getStockStyles(renderCase)),
    mount: mountAngular(hosts.StockHost, { ...options, plugins: [stockTheme, ...(options.plugins as object[])] }),
  }
  const fork: Side = {
    styles: await getForkStyles(renderCase),
    mount: mountAngular(getHost(renderCase), options),
  }
  return { stock, fork }
})

describe('the app\'s content options replace the fork\'s, Angular', () => {
  it('as its own template', async () => {
    await renderAndRead(
      await getForkStyles(markupCase()),
      mountAngular(hosts.OptionTemplateHost, {
        ...OPTIONS,
        plugins: allPlugins,
        initialView: 'resourceTimeGridWeek',
        views: { resourceTimeGrid: { dayHeaderClass: 'app-view-day-header' } },
      }),
      'angular-app-option-template',
      (root) => {
        expect(root.querySelectorAll('.app-event').length).toBeGreaterThan(0)
        expect(root.querySelectorAll('button svg').length).toBe(4) // the theme's icons stay
        // the app's options for a view join the theme's for that view
        expect(root.querySelectorAll('.app-view-day-header').length).toBeGreaterThan(0)
        expect(root.querySelectorAll('.fc-monarch-mb-1').length, 'the theme\'s resourceTimeGrid options').toBeGreaterThan(0)
      },
    )
  })

  it('as HTML', async () => {
    const renderCase = markupCase()
    await renderAndRead(
      await getForkStyles(renderCase),
      mountAngular(getHost(renderCase), {
        ...OPTIONS,
        plugins: allPlugins,
        initialView: 'resourceTimelineWeek',
        resourceExpanderContent: () => ({ html: '<i class="app-expander"></i>' }),
        buttons: { prev: { iconContent: () => ({ html: '<i class="app-icon"></i>' }) } },
      }),
      'angular-app-option',
      (root) => {
        expect(queryParts(root, 'resourceExpander').length).toBeGreaterThan(0)
        for (const expander of queryParts(root, 'resourceExpander')) {
          expect(getContentClassNames(expander)).toEqual(['app-expander'])
        }
        expect(root.querySelectorAll('.app-icon').length).toBe(1) // prev's, and the theme's for the others
        expect(root.querySelectorAll('button svg').length).toBe(3)
      },
    )
  })
})

it('keeps the merged root class callback until the app changes className', async () => {
  const renderCase = getCases('angular').find((item) => item.kind === 'standard')!
  const app = await getAngularApp()
  const ref = createComponent(getHost(renderCase), { environmentInjector: app.injector })
  const options = { plugins: plugins.standard, initialView: 'dayGridMonth', className: () => 'first' }
  ref.setInput('options', options)
  try {
    ref.changeDetectorRef.detectChanges()
    const calendar = getDebugNode(ref.location.nativeElement.querySelector('full-calendar'))!.componentInstance
    const first = calendar.options.className
    expect(first()).toMatch(/ first$/)

    ref.setInput('options', { ...options, scopeClass: 'compact' })
    ref.changeDetectorRef.detectChanges()
    expect(calendar.options.className).toBe(first)

    ref.setInput('options', { ...options, className: () => 'second' })
    ref.changeDetectorRef.detectChanges()
    expect(calendar.options.className).not.toBe(first)
    expect(calendar.options.className()).toBe(first().replace(/ first$/, ' second'))
  } finally {
    ref.destroy()
  }
})

// the Monarch fork, which has the most content markup
function markupCase(): RenderCase {
  return getMarkupCase(getCases('angular'), 'angular')
}

function getHost(renderCase: RenderCase): Type<unknown> {
  return (hosts as Record<string, Type<unknown>>)[`host_${renderCase.id.replace(/-/g, '_')}`]
}

function getAngularApp(): Promise<ApplicationRef> {
  return appPromise ??= createApplication({ providers: [provideZonelessChangeDetection()] })
}

/*
Mounts a host component into the element, as its own view in one application
*/
function mountAngular(host: Type<unknown>, options: object) {
  return async (el: HTMLElement) => {
    const app = await getAngularApp()
    const ref = createComponent(host, { environmentInjector: app.injector, hostElement: el.appendChild(document.createElement('div')) })
    ref.setInput('options', options)
    app.attachView(ref.hostView)
    ref.changeDetectorRef.detectChanges()
    return () => {
      app.detachView(ref.hostView)
      ref.destroy()
    }
  }
}

/*
A fork's stylesheets come with its component, which Angular adds to <head> while one is rendered and
removes after, so there's nothing to switch on; a Tailwind fork's Tailwind build comes from the app,
inlined here
*/
async function getForkStyles(renderCase: RenderCase): Promise<StyleToggle> {
  if (renderCase.styling === 'tailwind') {
    return inlineStyles([await getForkStylesheet(getTailwindPath(renderCase))])
  }
  return { enable() {}, disable() {} }
}

/*
The stock side checks it renders without the fork's component stylesheets
*/
function checkNoForkStyles(renderCase: RenderCase, toggle: StyleToggle): StyleToggle {
  return {
    enable() {
      const forkStyles = [...document.querySelectorAll('style')].filter((el) => el.textContent!.includes('Forked from'))
      expect(forkStyles.length, `the fork's stylesheets, while the stock theme renders (${renderCase.id})`).toBe(0)
      toggle.enable()
    },
    disable: toggle.disable,
  }
}
