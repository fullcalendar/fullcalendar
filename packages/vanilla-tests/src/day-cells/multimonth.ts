import { describe, expect, it, vi } from 'vitest'
import { CalendarOptions } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { getEventEls, queryPart, queryParts } from '../lib/models/events'
import { getVerticalScroller } from '../lib/models/slots'
import { getRectCenter, type Point, pointer } from '../lib/pointer'
import { waitForSettle } from '../lib/settle'

async function initMultiMonth(options: CalendarOptions) {
  const calendar = initCalendar({ initialView: 'multiMonthYear', initialDate: '2023-06-01', ...options })
  await waitForSettle()
  return { calendar, monthEls: queryParts(calendar.el, 'singleMonth') }
}

describe('multiMonth view', () => {
  it('spans the year in multiMonthYear', async () => {
    const { calendar, monthEls } = await initMultiMonth({})

    expect(calendar.view.currentStart).toEqual(new Date('2023-01-01T00:00:00Z'))
    expect(calendar.view.currentEnd).toEqual(new Date('2024-01-01T00:00:00Z'))
    expect(monthEls.map((el) => el.getAttribute('data-date'))).toEqual([
      '2023-01', '2023-02', '2023-03', '2023-04', '2023-05', '2023-06',
      '2023-07', '2023-08', '2023-09', '2023-10', '2023-11', '2023-12',
    ])
  })

  it('can have a custom duration', async () => {
    const { calendar, monthEls } = await initMultiMonth({ initialView: 'multiMonth', duration: { months: 2 } })

    expect(calendar.view.currentStart).toEqual(new Date('2023-06-01T00:00:00Z'))
    expect(calendar.view.currentEnd).toEqual(new Date('2023-08-01T00:00:00Z'))
    expect(monthEls.map((el) => el.getAttribute('data-date'))).toEqual(['2023-06', '2023-07'])
  })

  it('places months side by side when singleMonthMinWidth is small', async () => {
    const { monthEls } = await initMultiMonth({ singleMonthMinWidth: 100 })
    const [rect0, rect1] = [monthEls[0].getBoundingClientRect(), monthEls[1].getBoundingClientRect()]

    expect(rect0.right).toBeLessThanOrEqual(rect1.left)
    expect(rect0.top).toBe(rect1.top)
  })

  it.each([
    ['a large singleMonthMinWidth', { singleMonthMinWidth: 600 }],
    ['multiMonthMaxColumns:1', { multiMonthMaxColumns: 1 }],
  ])('stacks months with %s', async (_desc, options) => {
    const { monthEls } = await initMultiMonth(options)
    const [rect0, rect1] = [monthEls[0].getBoundingClientRect(), monthEls[1].getBoundingClientRect()]

    expect(rect0.bottom).toBeLessThanOrEqual(rect1.top)
    expect(rect0.left).toBe(rect1.left)
  })

  it('is scrolled to the current date initially, and to the top after navigating', async () => {
    const { calendar, monthEls } = await initMultiMonth({ multiMonthMaxColumns: 1 })
    const scrollerEl = getVerticalScroller(monthEls[5])

    expect(scrollerEl.scrollTop).toBeGreaterThan(0)
    expect(Math.abs(scrollerEl.getBoundingClientRect().top - monthEls[5].getBoundingClientRect().top)).toBeLessThan(2)

    calendar.next()
    await waitForSettle()
    calendar.prev()
    await waitForSettle()

    expect(scrollerEl.scrollTop).toBe(0)
  })

  it('renders events with weekends:false', async () => {
    const { calendar, monthEls } = await initMultiMonth({
      initialDate: '2023-01-25',
      weekends: false,
      events: [{ title: 'Conference', start: '2023-01-11', end: '2023-01-13' }],
    })

    expect(monthEls.length).toBe(12)
    expect(queryParts(monthEls[0], 'dayHeader').length).toBe(5)
    expect(getEventEls(calendar.el).length).toBe(1)
  })

  it('formats month titles with singleMonthTitleFormat', async () => {
    const { monthEls } = await initMultiMonth({ singleMonthTitleFormat: { month: 'short', year: 'numeric' } })

    expect(queryPart(monthEls[0], 'singleMonthHeaderInner')!.textContent).toBe('Jan 2023')
  })

  it('doesn\'t label month starts within the day cells', async () => {
    const { monthEls } = await initMultiMonth({})
    const labels = queryParts(monthEls[0], 'dayCellTopInner').map((el) => el.textContent)

    expect(labels.length).toBeGreaterThan(28)
    expect(labels.filter((text) => /\D/.test(text!))).toEqual([])
  })

  // https://github.com/fullcalendar/fullcalendar/issues/7287
  it('renders the whole year with validRange, with the days outside it disabled', async () => {
    const { calendar, monthEls } = await initMultiMonth({
      validRange: { start: '2023-04-01', end: '2023-09-01' },
    })

    expect(calendar.view.currentStart).toEqual(new Date('2023-01-01T00:00:00Z'))
    expect(calendar.view.currentEnd).toEqual(new Date('2024-01-01T00:00:00Z'))
    expect(monthEls.length).toBe(12)

    const datedCellsInMarch = queryParts(monthEls[2], 'dayCell').filter((el) => el.hasAttribute('data-date'))
    const datedCellsInApril = queryParts(monthEls[3], 'dayCell').filter((el) => el.hasAttribute('data-date'))
    expect(datedCellsInMarch).toEqual([])
    expect(datedCellsInApril.length).toBeGreaterThan(0)
  })

  // https://github.com/fullcalendar/fullcalendar/issues/8134
  describe('with months entirely outside validRange', () => {
    const validRange = { start: '2023-04-01', end: '2023-09-01' }

    it('renders events and business hours in the months it covers, and nothing in the others', async () => {
      const { calendar, monthEls } = await initMultiMonth({
        validRange,
        businessHours: true,
        events: [{ title: 'Inside', start: '2023-04-10' }, { title: 'Outside', start: '2023-02-10' }],
      })

      expect(getEventEls(calendar.el).map((el) => el.textContent)).toEqual([expect.stringContaining('Inside')])
      expect(queryParts(monthEls[3], 'nonBusinessHours').length).toBeGreaterThan(0)
      expect(queryParts(monthEls[2], 'nonBusinessHours')).toEqual([])
    })

    it('highlights a selection', async () => {
      const { calendar, monthEls } = await initMultiMonth({ validRange, selectable: true })

      calendar.select('2023-04-10', '2023-04-12')
      await waitForSettle()

      expect(queryParts(monthEls[3], 'highlight').length).toBeGreaterThan(0)
      expect(queryParts(monthEls[2], 'highlight')).toEqual([])
    })

    it('renders an event after navigating into a year the range covers only partly', async () => {
      const { calendar } = await initMultiMonth({
        validRange: { start: '2023-01-01', end: '2024-03-01' }, // all of 2023, so only navigating meets it
        events: [{ title: 'Next year', start: '2024-02-10' }],
      })

      calendar.next()
      await waitForSettle()

      expect(calendar.view.currentStart).toEqual(new Date('2024-01-01T00:00:00Z'))
      expect(getEventEls(calendar.el).map((el) => el.textContent)).toEqual([expect.stringContaining('Next year')])
    })

    // small months, so March and April are side by side, and scrolled into view
    function getMarchCellPoint(monthEls: HTMLElement[], index = 16): Point {
      const cellEl = queryParts(monthEls[2], 'dayCell')[index]
      cellEl.scrollIntoView({ block: 'center' })
      return getRectCenter(cellEl.getBoundingClientRect())
    }

    it('ignores a selection dragged in a month outside it', async () => {
      const select = vi.fn()
      const { monthEls } = await initMultiMonth({ validRange, selectable: true, singleMonthMinWidth: 100, select })

      await pointer.press(getMarchCellPoint(monthEls), async () => {
        await pointer.move(getMarchCellPoint(monthEls, 18))
      })
      await waitForSettle()

      expect(select).not.toHaveBeenCalled()
    })

    it('doesn\'t drop an event dragged into a month outside it', async () => {
      const eventDrop = vi.fn()
      const { calendar, monthEls } = await initMultiMonth({
        validRange,
        editable: true,
        singleMonthMinWidth: 100,
        events: [{ title: 'Inside', start: '2023-04-10' }],
        eventDrop,
      })

      const marchPoint = getMarchCellPoint(monthEls)
      await pointer.press(getRectCenter(getEventEls(calendar.el)[0].getBoundingClientRect()), async () => {
        await pointer.move(marchPoint)
      })
      await waitForSettle()

      expect(eventDrop).not.toHaveBeenCalled()
      expect(calendar.getEvents()[0].startStr).toBe('2023-04-10')
    })
  })

  // the month's slot bounds were swapped, so a timed slicing path trimmed a day off each end
  it('renders events on a month\'s first and last days with nextDayThreshold unset', async () => {
    const { calendar } = await initMultiMonth({
      nextDayThreshold: undefined,
      events: [{ title: 'First', start: '2023-04-01' }, { title: 'Last', start: '2023-04-30' }],
    })

    expect(getEventEls(calendar.el).length).toBe(2)
  })
})
