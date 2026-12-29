import { describe, expect, it, vi } from 'vitest'
import { initCalendar } from '../lib/calendar'
import { queryParts } from '../lib/models/events'
import { MultiMonthModel } from '../lib/models/multi-month'
import { pointer } from '../lib/pointer'
import { waitForSettle } from '../lib/settle'

describe('selecting dates in multiMonth', () => {
  const options = {
    initialView: 'multiMonthYear',
    initialDate: '2023-01-01',
    selectable: true,
    dragScroll: false,
  }

  it('selects the dragged-over days within a month', async () => {
    const select = vi.fn()
    const calendar = initCalendar({ ...options, select })
    await waitForSettle()

    const multiMonth = new MultiMonthModel(calendar.el)
    await multiMonth.selectDates('2023-01-10', '2023-01-17')

    expect(select).toHaveBeenCalledOnce()
    const info = select.mock.calls[0][0]
    expect(info.startStr).toBe('2023-01-10')
    expect(info.endStr).toBe('2023-01-18')
    expect(info.allDay).toBe(true)
    expect(info.view.type).toBe('multiMonthYear')
    expect(queryParts(multiMonth.getMonthEl('2023-01'), 'highlight').length).toBeGreaterThan(0)
  })

  // https://github.com/fullcalendar/fullcalendar/issues/7183
  it.each([
    ['forward, months side by side', '2023-01-30', '2023-02-02', {}],
    ['backward, months side by side', '2023-02-02', '2023-01-30', {}],
    ['forward, months stacked with multiMonthMaxColumns:1', '2023-01-30', '2023-02-02', { multiMonthMaxColumns: 1 }],
  ])('selects across two months\' grids (%s)', async (_desc, first, last, moreOptions) => {
    const select = vi.fn()
    const calendar = initCalendar({ ...options, ...moreOptions, select })
    await waitForSettle()

    const multiMonth = new MultiMonthModel(calendar.el)
    await multiMonth.selectDates(first, last)

    expect(select).toHaveBeenCalledOnce()
    const info = select.mock.calls[0][0]
    expect(info.startStr).toBe('2023-01-30')
    expect(info.endStr).toBe('2023-02-03')
    expect(info.allDay).toBe(true)
    // highlighted in both grids
    expect(queryParts(multiMonth.getMonthEl('2023-01'), 'highlight').length).toBeGreaterThan(0)
    expect(queryParts(multiMonth.getMonthEl('2023-02'), 'highlight').length).toBeGreaterThan(0)
    expect(queryParts(multiMonth.getMonthEl('2023-03'), 'highlight')).toEqual([])
  })

  it('does not extend a selection into a separate calendar', async () => {
    const select = vi.fn()
    const first = initCalendar({ ...options, select })
    const second = initCalendar({ ...options, select })
    await waitForSettle()

    const january = new MultiMonthModel(first.el).gridForDate('2023-01-30')
    const february = new MultiMonthModel(second.el).gridForDate('2023-02-02')
    await pointer.press(january.pointForEmptyDate('2023-01-30'), async () => {
      await pointer.move(february.pointForDate('2023-02-02'))
      await waitForSettle()
    })
    await waitForSettle()

    expect(select).not.toHaveBeenCalled()
    expect(queryParts(first.el, 'highlight')).toEqual([])
    expect(queryParts(second.el, 'highlight')).toEqual([])
  })
})
