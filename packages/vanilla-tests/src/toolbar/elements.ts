import { describe, expect, it } from 'vitest'
import { CalendarOptions, ToolbarElementInfo } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { queryParts } from '../lib/models/events'
import { ToolbarModel } from '../lib/models/toolbar'
import { waitForSettle } from '../lib/settle'

/*
Custom toolbar elements: toolbarElements, and the top-level toolbarElementContent.
SEE ALSO: options/slots.ts, for a toolbarElementContent slot
*/
describe('toolbar elements', () => {
  const options: CalendarOptions = {
    initialView: 'dayGridMonth',
    initialDate: '2014-06-04',
    headerToolbar: { start: 'search', end: 'today' },
  }

  function getStartSectionEl(calendar: { el: HTMLElement }): HTMLElement {
    return queryParts(ToolbarModel.header(calendar.el)!.el, 'toolbarSection')[0]
  }

  it('draws an element declared with true with toolbarElementContent, receiving its name', async () => {
    const infos: ToolbarElementInfo[] = []
    const calendar = initCalendar({
      ...options,
      toolbarElements: { search: true },
      toolbarElementContent: (info) => {
        infos.push(info)
        return { html: `<input class="my-search" placeholder="${info.name}">` }
      },
    })
    await waitForSettle()

    const sectionEl = getStartSectionEl(calendar)
    expect(sectionEl.querySelector<HTMLInputElement>('.my-search')!.placeholder).toBe('search')
    expect(sectionEl.querySelector('button')).toBe(null) // not read as a button
    expect(infos).toEqual([{ name: 'search' }])
  })

  it('draws nothing for an element declared with true when toolbarElementContent is unset', async () => {
    const calendar = initCalendar({
      ...options,
      toolbarElements: { search: true },
    })
    await waitForSettle()

    const sectionEl = getStartSectionEl(calendar)
    expect(sectionEl.querySelector('button')).toBe(null)
    expect(sectionEl.textContent).toBe('')
  })

  it('reads an undeclared name as a button', async () => {
    const calendar = initCalendar({
      ...options,
      toolbarElementContent: () => 'option',
    })
    await waitForSettle()

    const sectionEl = getStartSectionEl(calendar)
    expect(sectionEl.querySelector('button')!.textContent).toBe('search')
  })

  it('gives an element\'s own content precedence over toolbarElementContent', async () => {
    const calendar = initCalendar({
      ...options,
      toolbarElements: { search: 'own' },
      toolbarElementContent: () => 'option',
    })
    await waitForSettle()

    expect(getStartSectionEl(calendar).textContent).toBe('own')
  })

  it('falls back to toolbarElementContent when an element\'s own content returns true', async () => {
    const infos: ToolbarElementInfo[] = []
    const calendar = initCalendar({
      ...options,
      toolbarElements: {
        search: (info) => {
          infos.push(info)
          return true
        },
      },
      toolbarElementContent: (info) => `option ${info.name}`,
    })
    await waitForSettle()

    expect(getStartSectionEl(calendar).textContent).toBe('option search')
    expect(infos).toEqual([{ name: 'search' }])
  })

  it('doesn\'t call an element\'s content again when the toolbar rerenders', async () => {
    let callCnt = 0
    const calendar = initCalendar({
      ...options,
      toolbarElements: {
        search: () => {
          callCnt++
          return 'own'
        },
      },
      toolbarElementContent: () => 'option',
    })
    await waitForSettle()
    expect(callCnt).toBe(1)

    calendar.next() // a new title, so the toolbar rerenders
    await waitForSettle()
    expect(callCnt).toBe(1)
  })

  it('doesn\'t call toolbarElementContent again when given an equal toolbarElements', async () => {
    let callCnt = 0
    const calendar = initCalendar({
      ...options,
      toolbarElements: { search: true },
      toolbarElementContent: () => {
        callCnt++
        return 'option'
      },
    })
    await waitForSettle()
    expect(callCnt).toBe(1)

    calendar.setOption('toolbarElements', { search: true }) // as from a React rerender
    await waitForSettle()
    expect(callCnt).toBe(1)
  })
})
