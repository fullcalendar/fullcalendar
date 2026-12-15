import { describe, expect, it, onTestFinished } from 'vitest'
import { CalendarOptions } from 'fullcalendar'
import skeletonCss from 'fullcalendar/skeleton.css?inline'
import { appendTestElement, initCalendar } from '../lib/calendar'
import { DayGridModel } from '../lib/models/day-grid'
import { queryPart } from '../lib/models/events'
import { waitForSettle } from '../lib/settle'

/*
The "+N more" popover's z-index comes from popoverClass. The deprecated --fc-popover-z variable keeps
its old precedence: set on the popover itself, it beats the class, and inherited from the page, it
applies when the class sets no z-index. With neither, the popover gets the old default, 4.
*/

function injectCss(cssText: string, isFirst = false): void {
  const styleEl = document.createElement('style')
  styleEl.textContent = cssText
  document.head.insertBefore(styleEl, isFirst ? document.head.firstChild : null)
  onTestFinished(() => {
    styleEl.remove()
  })
}

const options: CalendarOptions = {
  initialView: 'dayGridMonth',
  initialDate: '2014-08-01',
  dayMaxEventRows: 2,
  events: Array.from({ length: 4 }, (_, i) => ({ title: `event${i + 1}`, start: '2014-08-05' })),
}

async function openPopover(popoverClass?: string): Promise<HTMLElement> {
  return (await openPopoverInCalendar(popoverClass)).popoverEl
}

async function openPopoverInCalendar(popoverClass?: string) {
  const calendar = initCalendar({ ...options, ...(popoverClass ? { popoverClass } : {}) })
  await waitForSettle()
  const popoverEl = await new DayGridModel(calendar.el).openMorePopover('2014-08-05')
  return { calendar, popoverEl }
}

describe('popover z-index', () => {
  it('defaults to 4 when neither a class nor the variable sets it', async () => {
    const popoverEl = await openPopover()
    expect(getComputedStyle(popoverEl).zIndex).toBe('4')
  })

  it('lets popoverClass beat the variable inherited from :root', async () => {
    injectCss(':root { --fc-popover-z: 66 } .test-popover-z { z-index: 50 }')
    const popoverEl = await openPopover('test-popover-z')
    expect(getComputedStyle(popoverEl).zIndex).toBe('50')
  })

  it('lets the variable set by popoverClass beat both its z-index and :root', async () => {
    injectCss(':root { --fc-popover-z: 66 } .test-popover-var { --fc-popover-z: 77; z-index: 50 }')
    const popoverEl = await openPopover('test-popover-var')
    expect(getComputedStyle(popoverEl).zIndex).toBe('77')
  })

  it('follows a popoverClass changed while the popover is open', async () => {
    injectCss('.test-popover-z { z-index: 50 }')
    const { calendar, popoverEl } = await openPopoverInCalendar()
    expect(getComputedStyle(popoverEl).zIndex).toBe('4')

    calendar.setOption('popoverClass', 'test-popover-z')
    await waitForSettle()

    expect(popoverEl.isConnected).toBe(true)
    expect(getComputedStyle(popoverEl).zIndex).toBe('50')
  })

  it('recalculates z-index when only scopeClass changes on an open popover', async () => {
    injectCss('.raised.popup { z-index: 50 } .legacy.popup { --fc-popover-z: 77 }')
    const { calendar, popoverEl } = await openPopoverInCalendar('popup')
    expect(getComputedStyle(popoverEl).zIndex).toBe('4')

    for (const [scopeClass, expected] of [['raised', '50'], ['legacy', '77'], ['', '4']]) {
      calendar.setOption('scopeClass', scopeClass)
      await waitForSettle()
      expect(popoverEl.isConnected).toBe(true)
      expect(getComputedStyle(popoverEl).zIndex).toBe(expected)
    }
  })

  it('uses the variable on :root when popoverClass sets no z-index, even loaded before FullCalendar\'s CSS', async () => {
    injectCss(':root { --fc-popover-z: 66 }', true)
    const popoverEl = await openPopover()
    expect(getComputedStyle(popoverEl).zIndex).toBe('66')
  })

  // the popover is appended to the shadow root, so the variable is inherited from the host
  it('lets popoverClass beat the variable inherited from a shadow host', async () => {
    const hostEl = appendTestElement(document.createElement('div'))
    hostEl.style.setProperty('--fc-popover-z', '66')
    const shadowRoot = hostEl.attachShadow({ mode: 'open' })
    const styleEl = document.createElement('style')
    styleEl.textContent = skeletonCss + '.test-popover-z { z-index: 50 }'
    const calendarEl = document.createElement('div')
    shadowRoot.append(styleEl, calendarEl)

    const calendar = initCalendar({ ...options, popoverClass: 'test-popover-z' }, calendarEl)
    await waitForSettle()
    await new DayGridModel(calendar.el).openMorePopover('2014-08-05')

    expect(getComputedStyle(queryPart(shadowRoot, 'popover')!).zIndex).toBe('50')
  })
})
