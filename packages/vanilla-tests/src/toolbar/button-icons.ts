import { describe, expect, it } from 'vitest'
import { ButtonInfo, CalendarOptions } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { ToolbarModel } from '../lib/models/toolbar'
import { waitForSettle } from '../lib/settle'

/*
Toolbar button icons: a button's own iconContent and iconClass, and the top-level buttonIconContent.
The test default headerToolbar is start:'title', end:'today prev,next', and the Classic theme gives prev
and next their own iconContent (chevron SVGs).
SEE ALSO: options/slots.ts, for a buttonIconContent slot
*/
describe('button icons', () => {
  const options: CalendarOptions = {
    initialView: 'dayGridMonth',
    initialDate: '2014-06-04',
  }

  function getButton(calendar: { el: HTMLElement }, label: string): HTMLButtonElement {
    return ToolbarModel.header(calendar.el)!.getButton(label)
  }

  describe('buttonIconContent', () => {
    it('draws the icon of each button that shows one, receiving ButtonInfo', async () => {
      const infos: ButtonInfo[] = []
      const calendar = initCalendar({
        ...options,
        buttons: { today: { display: 'icon' } },
        buttonIconContent: (info) => {
          infos.push(info)
          return { html: `<i class="my-icon">${info.name}</i>` }
        },
      })
      await waitForSettle()

      const todayEl = getButton(calendar, 'This Month')
      expect(todayEl.querySelector('.my-icon')!.textContent).toBe('today')
      expect(todayEl.textContent).toBe('today') // the icon alone, no text
      expect(infos.map((info) => info.name)).toEqual(['today']) // not prev and next, which have their own
      expect(infos[0]).toMatchObject({ name: 'today', isIconOnly: true, isPrimary: false, isSelected: false })
    })

    it('loses to a button\'s own iconContent', async () => {
      const calendar = initCalendar({
        ...options,
        buttonIconContent: () => ({ html: '<i class="my-icon"></i>' }),
      })
      await waitForSettle()

      const prevEl = getButton(calendar, 'Previous Month')
      expect(prevEl.querySelector('svg')).not.toBe(null) // Classic's chevron
      expect(prevEl.querySelector('.my-icon')).toBe(null)
    })

    it('is what a button\'s own iconContent falls back to by returning true', async () => {
      const infos: ButtonInfo[] = []
      const calendar = initCalendar({
        ...options,
        buttons: {
          prev: {
            iconContent: (info) => {
              infos.push(info)
              return true
            },
          },
        },
        buttonIconContent: (info) => ({ html: `<i class="my-icon">${info.name}</i>` }),
      })
      await waitForSettle()

      const prevEl = getButton(calendar, 'Previous Month')
      expect(prevEl.querySelector('svg')).toBe(null)
      expect(prevEl.querySelector('.my-icon')!.textContent).toBe('prev')
      expect(infos[0]).toMatchObject({ name: 'prev', isIconOnly: true })
    })

    it('loses to a button\'s own iconClass', async () => {
      const calendar = initCalendar({
        ...options,
        buttons: { today: { display: 'icon', iconClass: 'my-icon-class' } },
        buttonIconContent: () => ({ html: '<i class="my-icon"></i>' }),
      })
      await waitForSettle()

      const todayEl = getButton(calendar, 'This Month')
      expect(todayEl.querySelector('.my-icon-class')).not.toBe(null)
      expect(todayEl.querySelector('.my-icon')).toBe(null)
    })

    it('doesn\'t make a button show an icon with buttonDisplay \'auto\'', async () => {
      const names: string[] = []
      const calendar = initCalendar({
        ...options,
        buttonIconContent: (info) => {
          names.push(info.name)
          return { html: '<i class="my-icon"></i>' }
        },
      })
      await waitForSettle()

      const todayEl = getButton(calendar, 'This Month')
      expect(todayEl.textContent).toBe('Today')
      expect(todayEl.querySelector('.my-icon')).toBe(null)
      expect(names).toEqual([])
    })

    it('draws every button\'s icon with buttonDisplay \'icon-text\'', async () => {
      const calendar = initCalendar({
        ...options,
        buttonDisplay: 'icon-text',
        buttonIconContent: (info) => ({ html: `<i class="my-icon">${info.name}:</i>` }),
      })
      await waitForSettle()

      const todayEl = getButton(calendar, 'This Month')
      expect(todayEl.textContent).toBe('today:Today')
    })

    it('can be a plain value, even 0', async () => {
      const calendar = initCalendar({
        ...options,
        buttons: { today: { display: 'icon' } },
        buttonIconContent: 0 as any,
      })
      await waitForSettle()

      expect(getButton(calendar, 'This Month').textContent).toBe('0')
    })
  })

  describe('a button\'s own iconContent', () => {
    it('isn\'t called again for a grouped button whose ButtonInfo is unchanged', async () => {
      let callCnt = 0
      const calendar = initCalendar({
        ...options,
        buttons: {
          prev: {
            iconContent: () => {
              callCnt++
              return 'P'
            },
          },
        },
      })
      await waitForSettle()
      expect(callCnt).toBe(1)

      calendar.next() // a new title, so the toolbar rerenders
      await waitForSettle()
      expect(callCnt).toBe(1)
    })

    it('receives ButtonInfo', async () => {
      const infos: ButtonInfo[] = []
      const calendar = initCalendar({
        ...options,
        buttons: {
          next: {
            iconContent: (info) => {
              infos.push(info)
              return 'N'
            },
          },
        },
      })
      await waitForSettle()

      expect(getButton(calendar, 'Next Month').textContent).toBe('N')
      expect(infos[0]).toMatchObject({ name: 'next', isIconOnly: true, buttonGroup: { hasSelection: false } })
    })
  })
})
