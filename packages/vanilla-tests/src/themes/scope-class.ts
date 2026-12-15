import { beforeEach, describe, expect, it } from 'vitest'
import { appendTestElement, initCalendar } from '../lib/calendar'
import { DayGridModel } from '../lib/models/day-grid'
import { getEventEls, queryPart, queryParts } from '../lib/models/events'
import { pointer } from '../lib/pointer'
import { waitForSettle } from '../lib/settle'

describe('scopeClass', () => {
  const options = {
    initialView: 'dayGridMonth',
    initialDate: '2014-08-01',
    className: 'layout',
    scopeClass: 'compact sales',
  }

  beforeEach(() => {
    const style = appendTestElement(document.createElement('style'))
    style.textContent = `
      body { font-size: 10px; line-height: 1 }
      .compact { --fc-classic-event-font-size: 11px }
    `
  })

  it('joins theme and app classes on the root and popover, leaving ordinary events alone', async () => {
    const calendar = initCalendar({
      ...options,
      dayMaxEventRows: 2,
      popoverClass: 'popup',
      events: Array.from({ length: 4 }, (_, i) => ({ title: String(i), start: '2014-08-05' })),
    })
    await waitForSettle()
    const popover = await new DayGridModel(calendar.el).openMorePopover('2014-08-05')

    expect(calendar.el.matches('.test-part-scope.compact.sales.layout')).toBe(true)
    expect(popover.matches('.test-part-scope.compact.sales.popup')).toBe(true)
    expect(getComputedStyle(popover).fontSize).toBe('16px')
    expect(getComputedStyle(popover).lineHeight).toBe('24px')
    expect(popover.classList.contains('layout')).toBe(false)
    expect(getEventEls(popover)[0].classList.contains('compact')).toBe(false)
    expect(getComputedStyle(queryPart(popover, 'rowEventInner')!).fontSize).toBe('11px')

    calendar.resetOptions({ scopeClass: 'expanded' }, ['scopeClass'])
    await waitForSettle()
    expect(popover.isConnected).toBe(true)
    expect(getComputedStyle(queryPart(popover, 'rowEventInner')!).fontSize).toBe('12px')
    for (const el of [calendar.el, popover]) {
      expect(el.matches('.test-part-scope.expanded')).toBe(true)
      expect(el.matches('.compact, .sales')).toBe(false)
    }
  })

  it('keeps the sizes of two calendars independent', async () => {
    const events = [{ start: '2014-08-05' }]
    const compact = initCalendar({ ...options, events })
    const normal = initCalendar({ ...options, scopeClass: 'normal', events })
    await waitForSettle()

    expect(getComputedStyle(queryPart(compact.el, 'rowEventInner')!).fontSize).toBe('11px')
    expect(getComputedStyle(queryPart(normal.el, 'rowEventInner')!).fontSize).toBe('12px')
  })

  it('adds the scope to the floating drag copy only and preserves event classes', async () => {
    const calendar = initCalendar({
      ...options,
      editable: true,
      eventClass: 'appointment',
      events: [{ id: '1', start: '2014-08-05' }],
    })
    await waitForSettle()
    const grid = new DayGridModel(calendar.el)
    const { point } = grid.pointForEventOnDate('1', '2014-08-05')

    await pointer.press(point, async () => {
      await pointer.move(grid.pointForDate('2014-08-07'))
      const copies = queryParts(document.body, 'event').filter((el) => !calendar.el.contains(el))
      expect(copies).toHaveLength(1)
      expect(copies[0].matches('.test-part-scope.compact.sales.appointment')).toBe(true)
      expect(getComputedStyle(copies[0]).fontSize).toBe('16px')
      expect(getComputedStyle(copies[0]).lineHeight).toBe('24px')
      expect(copies[0].classList.contains('layout')).toBe(false)
      expect(getComputedStyle(queryPart(copies[0], 'rowEventInner')!).fontSize).toBe('11px')
      expect(calendar.el.querySelector('.compact')).toBeNull()
    })
    await waitForSettle()
    expect(document.querySelectorAll('.compact')).toHaveLength(1)
  })
})
