import { describe, expect, it } from 'vitest'
import { CalendarOptions } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { getEventEls, queryParts } from '../lib/models/events'
import { ToolbarModel } from '../lib/models/toolbar'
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

  describe('buttonIconContent', () => {
    // the test default headerToolbar is start:'title', end:'today prev,next'
    it('replaces the theme\'s own button icons, receiving ButtonInfo', async () => {
      const calendar = initCalendar({
        ...options,
        ...buildSlotOptions({
          buttonIconContent: (info) => `slot-${info.name}`,
        }),
        buttonIconContent: () => 'option',
      })
      await waitForSettle()

      const toolbar = ToolbarModel.header(calendar.el)!
      const prevEl = toolbar.getButton('Previous Month')
      expect(querySlotEls(prevEl).length).toBe(1)
      expect(prevEl.textContent).toBe('slot-prev')
      expect(prevEl.querySelector('svg')).toBe(null) // not also Classic's chevron
      expect(toolbar.getButton('Next Month').textContent).toBe('slot-next')

      // with buttonDisplay 'auto', a button without its own icon shows text, and no slot
      const todayEl = toolbar.getButton('This Month')
      expect(querySlotEls(todayEl).length).toBe(0)
      expect(todayEl.textContent).toBe('Today')
    })

    it('replaces a button\'s own iconClass', async () => {
      const calendar = initCalendar({
        ...options,
        ...buildSlotOptions({
          buttonIconContent: (info) => `slot-${info.name}`,
        }),
        buttons: { today: { iconClass: 'my-icon-class' } },
      })
      await waitForSettle()

      const todayEl = ToolbarModel.header(calendar.el)!.getButton('This Month')
      expect(todayEl.textContent).toBe('slot-today')
      expect(todayEl.querySelector('.my-icon-class')).toBe(null)
    })
  })

  describe('toolbarElementContent', () => {
    function getStartSectionEl(calendar: { el: HTMLElement }): HTMLElement {
      return queryParts(ToolbarModel.header(calendar.el)!.el, 'toolbarSection')[0]
    }

    it('draws an element declared with true, receiving its name', async () => {
      const calendar = initCalendar({
        ...options,
        ...buildSlotOptions({
          toolbarElementContent: (info) => `slot-${info.name}`,
        }),
        headerToolbar: { start: 'search', end: 'today' },
        toolbarElements: { search: true },
      })
      await waitForSettle()

      const sectionEl = getStartSectionEl(calendar)
      expect(querySlotEls(sectionEl).length).toBe(1)
      expect(sectionEl.textContent).toBe('slot-search')
    })

    it('replaces an element\'s own content', async () => {
      let ownCallCnt = 0
      const calendar = initCalendar({
        ...options,
        ...buildSlotOptions({
          toolbarElementContent: (info) => `slot-${info.name}`,
        }),
        headerToolbar: { start: 'search', end: 'today' },
        toolbarElements: {
          search: () => {
            ownCallCnt++
            return 'own'
          },
        },
      })
      await waitForSettle()

      expect(getStartSectionEl(calendar).textContent).toBe('slot-search')
      expect(ownCallCnt).toBe(0)
    })
  })
})
