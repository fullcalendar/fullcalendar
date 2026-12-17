/*
MUI forks, unedited, rendered after the stock MUI component each replaces, in an MUI theme with CSS
variables, each side with only its own stylesheets: the fork's EventCalendar against the stock
EventCalendar in the standard views, and its Scheduler against ResourceTimeline and ResourceTimeGrid.
The fork's components get the plugins, views and nav links the stock ones include, as the wiring steps
say. MUI's own styles (emotion's) are on the page for both sides.
*/
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { describe, expect, it } from 'vitest'
import { ThemeProvider, createTheme } from '@mui/material/styles'
import dayGridPlugin from '@fullcalendar/react/daygrid'
import timeGridPlugin from '@fullcalendar/react/timegrid'
import listPlugin from '@fullcalendar/react/list'
import interactionPlugin from '@fullcalendar/react/interaction'
import multiMonthPlugin from '@fullcalendar/react/multimonth'
import adaptivePlugin from '@fullcalendar/react-scheduler/adaptive'
import scrollGridPlugin from '@fullcalendar/react-scheduler/scrollgrid'
import resourceTimelinePlugin from '@fullcalendar/react-scheduler/resource-timeline'
import resourceTimeGridPlugin from '@fullcalendar/react-scheduler/resource-timegrid'
import '@fullcalendar/react/skeleton.css'
import { type MuiCase, type RenderCase, getMuiCases } from './matrix.ts'
import {
  type StyleToggle,
  OPTIONS,
  SIZE,
  STANDARD_OPTIONS,
  compareRendered,
  disableInjectedStyles,
  expectSame,
  getForkStylesheet,
  getTailwindDifferences,
  injectedStyles,
  inlineStyles,
  interact,
  partsPlugin,
  renderAndRead,
  settle,
} from './lib.ts'

type Component = React.ComponentType<Record<string, unknown>>

const muiTheme = createTheme({ cssVariables: true })

const forks = import.meta.glob<{ default: Component }>('./.forks/mui-*/{Scheduler,EventCalendar}.{tsx,jsx}')
// copied from theming/ui-mui/src/<theme>/ by write-forks.ts
const stockComponents = import.meta.glob<{ default: Component }>('./.forks/mui-stock-*/{EventCalendar,ResourceTimeline,ResourceTimeGrid}.tsx')

/*
Each stock component, the fork's component that replaces it, and what the stock one includes, in its
order (theming/ui-mui/src/<theme>/), which the fork's gets as props
*/
const COMPARISONS = [
  {
    stock: 'EventCalendar',
    fork: 'EventCalendar',
    plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin, multiMonthPlugin],
    availableViews: ['dayGridMonth', 'timeGridWeek', 'timeGridDay', 'listWeek', 'multiMonthYear'],
    navLinks: ['timeGridDay', 'timeGridWeek'],
    views: ['dayGridMonth', 'timeGridWeek', 'listWeek', 'multiMonthYear'],
    scheduler: false,
  },
  {
    stock: 'ResourceTimeline',
    fork: 'Scheduler',
    plugins: [adaptivePlugin, interactionPlugin, resourceTimelinePlugin],
    availableViews: ['resourceTimelineDay', 'resourceTimelineWeek'],
    navLinks: ['resourceTimelineDay', 'resourceTimelineWeek'],
    views: ['resourceTimelineWeek'],
    scheduler: true,
  },
  {
    stock: 'ResourceTimeGrid',
    fork: 'Scheduler',
    plugins: [adaptivePlugin, interactionPlugin, scrollGridPlugin, resourceTimeGridPlugin],
    availableViews: ['resourceTimeGridDay', 'resourceTimeGridWeek'],
    navLinks: ['resourceTimeGridDay', 'resourceTimeGridWeek'],
    views: ['resourceTimeGridDay'],
    scheduler: true,
  },
]

// the toolbar is MUI's, so FullCalendar's own isn't an option
const { headerToolbar: _headerToolbar, ...schedulerOptions } = OPTIONS
const { headerToolbar: _standardToolbar, ...standardOptions } = STANDARD_OPTIONS

for (const muiCase of getMuiCases(SIZE)) {
  describe(muiCase.id, () => {
    for (const comparison of COMPARISONS.filter((item) => muiCase.scheduler || !item.scheduler)) {
      for (const view of comparison.views) {
        if (SIZE === 'smoke' && view !== 'timeGridWeek') {
          continue
        }
        it(`renders ${view} as the stock ${comparison.stock} does`, async () => {
          const options = {
            ...(comparison.scheduler ? schedulerOptions : standardOptions),
            initialView: view,
          }
          const stockComponent = await loadStock(muiCase.theme, comparison.stock)
          const forkComponent = await loadFork(muiCase, comparison.fork)
          const read = (root: HTMLElement) => interact(root, view !== 'multiMonthYear')
          const name = `${muiCase.id}-${comparison.stock}-${view}`

          const stockResult = await renderAndRead(
            await getStockStyles(muiCase),
            mountMui(stockComponent, { ...options, plugins: [partsPlugin] }),
            `${name}-stock`,
            read,
          )
          const forkResult = await renderAndRead(
            await getForkStyles(muiCase),
            mountMui(forkComponent, {
              ...options,
              plugins: [...comparison.plugins, partsPlugin],
              availableViews: comparison.availableViews,
              navLinkDayClick: comparison.navLinks[0],
              navLinkWeekClick: comparison.navLinks[1],
            }),
            `${name}-fork`,
            read,
          )

          // a calendar rendered, in the theme's classes
          expect(stockResult.elements.length).toBeGreaterThan(100)
          if (muiCase.styling === 'css') {
            expect(forkResult.classNames.filter((className) => className.startsWith(`fc-${muiCase.theme}-`)).length).toBeGreaterThan(10)
          }
          const knownDifferences = muiCase.styling === 'tailwind'
            ? getTailwindDifferences({ theme: muiCase.theme } as RenderCase, await getForkStylesheet(`${muiCase.id}/tailwind.css`))
            : undefined
          expectSame(compareRendered(stockResult.elements, forkResult.elements, knownDifferences))
        })
      }
    }
  })
}

async function loadStock(theme: string, name: string): Promise<Component> {
  const module = await stockComponents[`./.forks/mui-stock-${theme}/${name}.tsx`]()
  return module.default
}

async function loadFork(muiCase: MuiCase, name: string): Promise<Component> {
  const extension = muiCase.typescript ? 'tsx' : 'jsx'
  const module = await forks[`./.forks/${muiCase.id}/${name}.${extension}`]()
  await settle() // a CSS module's <style> is injected
  disableInjectedStyles('/.forks/')
  return module.default
}

/*
The stock MUI theme.css, unprefixed, as the source has it, with Preflight in a Tailwind comparison
*/
async function getStockStyles(muiCase: MuiCase): Promise<StyleToggle> {
  return inlineStyles([
    ...(muiCase.styling === 'tailwind' ? [await getForkStylesheet('preflight.css')] : []),
    await getForkStylesheet(`mui-stock-${muiCase.theme}/theme.css`),
  ])
}

/*
The fork's stylesheet, as the app imports it: theme.css or the Tailwind build, inlined, or the CSS
module its components import, as Vite injected it
*/
async function getForkStyles(muiCase: MuiCase): Promise<StyleToggle> {
  if (muiCase.styling === 'css-modules') {
    return injectedStyles(`/.forks/${muiCase.id}/`)
  }
  return inlineStyles([await getForkStylesheet(`${muiCase.id}/${muiCase.styling === 'tailwind' ? 'tailwind' : 'theme'}.css`)])
}

function mountMui(component: Component, props: Record<string, unknown>) {
  const Component = component
  return (el: HTMLElement) => {
    const root = createRoot(el)
    flushSync(() => root.render(
      <ThemeProvider theme={muiTheme}>
        <Component {...props} />
      </ThemeProvider>,
    ))
    return () => root.unmount()
  }
}
