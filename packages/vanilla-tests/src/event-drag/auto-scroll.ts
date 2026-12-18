import { describe, expect, it, vi } from 'vitest'
import { createCalendarElement, initCalendar } from '../lib/calendar'
import { TimeGridModel } from '../lib/models/time-grid'
import { getSlotLaneEls, getVerticalScroller } from '../lib/models/slots'
import { getRectCenter, pointer } from '../lib/pointer'
import { waitForSettle } from '../lib/settle'

/*
While dragging, FullCalendar's AutoScroller scrolls a scroller when the pointer is within 50px of its
edge (faster the closer it is), once per animation frame, without the pointer moving.
waitForSettle doesn't track auto-scrolling, so the tests poll for it.
*/
describe('event dragging auto-scroll (dragScroll)', () => {
  const options = {
    initialView: 'timeGridWeek',
    initialDate: '2014-06-11',
    editable: true,
    height: 400,
    scrollTime: '00:00',
    events: [{ id: '1', start: '2014-06-11T01:00:00', end: '2014-06-11T02:00:00' }],
  }

  it.each([
    ['scrolls the time grid down while the pointer rests near its bottom edge', true],
    ['doesn\'t scroll with dragScroll:false', false],
  ])('%s', async (_desc, dragScroll) => {
    const eventDrop = vi.fn()
    const calendar = initCalendar({ ...options, dragScroll, eventDrop })
    await waitForSettle()

    const timeGrid = new TimeGridModel(calendar.el)
    const scroller = getVerticalScroller(timeGrid.getDayLane('2014-06-11'))
    expect(scroller.scrollTop).toBe(0)

    // grab the event at its first slot's center, so the drop is the slot under the pointer
    const { point: grabPoint } = timeGrid.pointForEventAt('1', '2014-06-11T01:15')
    const holdPoint = { x: grabPoint.x, y: scroller.getBoundingClientRect().bottom - 5 }
    const heldSlotTime = getSlotTimeAt(calendar.el, holdPoint.y)

    await pointer.press(grabPoint, async () => {
      await pointer.move(holdPoint)

      if (dragScroll) {
        await expect.poll(() => scroller.scrollTop, { timeout: 5000 }).toBeGreaterThan(200)
      } else {
        await waitForAnimationFrames(30) // ample frames to have scrolled, if it were going to
        expect(scroller.scrollTop).toBe(0)
      }
      await waitForSettle()
    })
    await waitForSettle()

    expect(eventDrop).toHaveBeenCalledOnce()
    const event = calendar.getEventById('1')!
    expect(event.startStr.slice(0, 11)).toBe('2014-06-11T')

    if (dragScroll) {
      // dropped below what was initially in view
      expect(event.startStr.slice(11, 19) > heldSlotTime).toBe(true)
    } else {
      expect(event.startStr).toBe(`2014-06-11T${heldSlotTime}Z`)
    }
  })

  it.each([
    { direction: 'ltr', edge: 'left', sign: -1 },
    { direction: 'ltr', edge: 'right', sign: 1 },
    { direction: 'rtl', edge: 'left', sign: -1 },
    { direction: 'rtl', edge: 'right', sign: 1 },
  ] as const)('scrolls toward the physical $edge in $direction TimeGrid', async ({ direction, edge, sign }) => {
    const el = createCalendarElement()
    el.style.width = '640px'
    el.style.margin = '18px'
    const eventDrop = vi.fn()
    const calendar = initCalendar({
      ...options,
      direction,
      headerToolbar: false,
      allDaySlot: false,
      height: 340,
      slotMinTime: '08:00:00',
      slotMaxTime: '18:00:00',
      scrollTime: '08:00:00',
      events: [{ id: '1', start: '2014-06-11T10:00:00', end: '2014-06-11T11:30:00' }],
      eventDrop,
    }, el)
    await waitForSettle()

    const timeGrid = new TimeGridModel(calendar.el)
    const scroller = getVerticalScroller(timeGrid.getDayLane('2014-06-11'))
    scroller.style.overflowX = 'auto'
    const canvas = scroller.firstElementChild as HTMLElement
    canvas.style.minWidth = '1400px'
    // Chromium exposes an RTL element's distance from the right as a non-positive scrollLeft.
    scroller.scrollLeft = direction === 'rtl' ? -380 : 380
    await waitForAnimationFrames(2)
    const startScroll = scroller.scrollLeft
    expect(Math.abs(startScroll)).toBe(380)

    const grab = getRectCenter(timeGrid.getEventEls('1')[0].getBoundingClientRect())
    const scrollerRect = scroller.getBoundingClientRect()
    const hold = { x: scrollerRect[edge] - sign * 8, y: grab.y }
    const release = { x: scrollerRect[edge] - sign * 80, y: grab.y }
    let targetDate: string | null = null

    await pointer.press(grab, async () => {
      await pointer.move(hold)
      await expect.poll(() => (scroller.scrollLeft - startScroll) * sign).toBeGreaterThan(90)
      // Leave the edge while still dragging so the release hit is stable.
      await pointer.move(release)
      await waitForSettle()
      const lane = Array.from(scroller.querySelectorAll('[data-date]')).find((candidate) => {
        const rect = candidate.getBoundingClientRect()
        return rect.left <= release.x && release.x < rect.right &&
          rect.top <= release.y && release.y < rect.bottom
      })
      targetDate = lane?.getAttribute('data-date') ?? null
    })
    await waitForSettle()

    expect(targetDate).not.toBeNull()
    expect(eventDrop).toHaveBeenCalledOnce()
    expect(calendar.getEventById('1')!.startStr.slice(0, 10)).toBe(targetDate)

    const stoppedAt = scroller.scrollLeft
    await pointer.move(hold)
    await waitForAnimationFrames(8)
    expect(scroller.scrollLeft).toBe(stoppedAt)
  })
})

/*
The data-time (`HH:mm:ss`) of the slot at the viewport y.
*/
function getSlotTimeAt(root: HTMLElement, y: number): string {
  const slotEl = getSlotLaneEls(root).find((el) => {
    const rect = el.getBoundingClientRect()
    return rect.top <= y && y < rect.bottom
  })

  if (!slotEl) {
    throw new Error(`No slot at y=${y}`)
  }
  return slotEl.getAttribute('data-time')!
}

async function waitForAnimationFrames(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    await new Promise((resolve) => requestAnimationFrame(resolve))
  }
}
