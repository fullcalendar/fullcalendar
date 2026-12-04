import { describe, expect, it } from 'vitest'
import { CalendarOptions } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { getEventEls } from '../lib/models/events'
import { waitForSettle } from '../lib/settle'
import { buildSlotOptions, querySlotEls } from '../lib/slots'

/*
A Vue slot or Angular template, faked by buildSlotOptions, against a content option for the same part:
only the slot renders, and the option isn't called.
SEE ALSO: the connectors' own tests, in standard/packages/vue3/tests and standard/packages/angular
*/
describe('a slot and a content option for the same part', () => {
  const options: CalendarOptions = {
    initialView: 'dayGridMonth',
    initialDate: '2014-07-01',
    events: [{ title: 'event0', start: '2014-07-02' }],
  }

  const eventSlotOptions = buildSlotOptions({
    eventContent: (info) => `slot ${info.event.title}`,
  })

  it('renders the slot alone when the option is unset', async () => {
    const calendar = initCalendar({ ...options, ...eventSlotOptions })
    await waitForSettle()

    const [eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).length).toBe(1)
    expect(eventEl.textContent).toBe('slot event0') // not also core's default time and title
  })

  it.each<[string, () => any]>([
    ['a string', () => 'option'],
    ['html', () => ({ html: '<i>option</i>' })],
    ['dom nodes', () => ({ domNodes: [document.createTextNode('option')] })],
    ['true, to use the default', () => true],
    ['an object for the connector', () => ({ isConnectorNode: true })],
  ])('renders only the slot when the option returns %s', async (_label, getRes) => {
    let optionCallCnt = 0
    const calendar = initCalendar({
      ...options,
      ...eventSlotOptions,
      eventContent: () => {
        optionCallCnt++
        return getRes()
      },
    })
    await waitForSettle()

    const [eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).length).toBe(1)
    expect(eventEl.textContent).toBe('slot event0')
    expect(optionCallCnt).toBe(0)
  })

  it('renders the option once the slot is removed, and the slot once it\'s added back', async () => {
    const calendar = initCalendar({
      ...options,
      ...eventSlotOptions,
      eventContent: 'option',
    })
    await waitForSettle()

    calendar.setOption('customRenderingMetaMap', {})
    await waitForSettle()
    let [eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).length).toBe(0)
    expect(eventEl.textContent).toBe('option')

    calendar.setOption('customRenderingMetaMap', eventSlotOptions.customRenderingMetaMap)
    await waitForSettle()
    ;[eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).length).toBe(1)
    expect(eventEl.textContent).toBe('slot event0')
  })

  it('renders rowEventBeforeContent and rowEventAfterContent slots, even with no option', async () => {
    const calendar = initCalendar({
      ...options,
      ...buildSlotOptions({
        rowEventBeforeContent: () => 'before',
        rowEventAfterContent: () => 'after',
      }),
    })
    await waitForSettle()

    const [eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).map((el) => el.textContent)).toEqual(['before', 'after'])
  })

  it('renders rowEventBeforeContent and rowEventAfterContent slots in place of the options', async () => {
    const calendar = initCalendar({
      ...options,
      ...buildSlotOptions({
        rowEventBeforeContent: () => 'before',
        rowEventAfterContent: () => 'after',
      }),
      rowEventBeforeContent: 'option-before',
      rowEventAfterContent: 'option-after',
    })
    await waitForSettle()

    const [eventEl] = getEventEls(calendar.el)
    expect(querySlotEls(eventEl).map((el) => el.textContent)).toEqual(['before', 'after'])
    expect(eventEl.textContent).not.toContain('option')
  })
})
