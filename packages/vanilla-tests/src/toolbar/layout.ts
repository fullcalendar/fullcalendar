import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { Calendar, CalendarOptions } from 'fullcalendar'
import dayGridPlugin from 'fullcalendar/daygrid'
import { appendTestElement, initCalendar } from '../lib/calendar'
import { queryPart, queryParts } from '../lib/models/events'
import { waitForSettle } from '../lib/settle'
import testPlugin from '../lib/test-plugin'

function injectCss(cssText: string): void {
  const styleEl = document.createElement('style')
  styleEl.textContent = cssText
  document.head.appendChild(styleEl)
  onTestFinished(() => {
    styleEl.remove()
  })
}

async function renderToolbar(options: CalendarOptions) {
  const calendar = initCalendar({
    initialView: 'dayGridMonth',
    initialDate: '2024-05-14',
    headerToolbar: { start: 'title', center: '', end: 'today prev,next' },
    ...options,
  })
  await waitForSettle()
  const toolbarEl = queryPart(calendar.el, 'toolbar')!
  const sectionEls = queryParts(toolbarEl, 'toolbarSection')
  return { calendar, toolbarEl, sectionEls }
}

describe('toolbarLayout', () => {
  it('lays out the toolbar and its sections in a wrapping row with \'wrap\', the stock themes\' setting', async () => {
    const { toolbarEl, sectionEls } = await renderToolbar({}) // the classic theme

    const toolbarStyle = getComputedStyle(toolbarEl)
    expect(toolbarStyle.display).toBe('flex')
    expect(toolbarStyle.flexDirection).toBe('row')
    expect(toolbarStyle.flexWrap).toBe('wrap')
    expect(toolbarStyle.alignItems).toBe('center')
    expect(toolbarStyle.justifyContent).toBe('space-between')
    expect(toolbarStyle.columnGap).toBe('12px') // the theme's gap

    expect(sectionEls).toHaveLength(3)
    for (const sectionEl of sectionEls) {
      const sectionStyle = getComputedStyle(sectionEl)
      expect(sectionStyle.display).toBe('flex')
      expect(sectionStyle.flexDirection).toBe('row')
      expect(sectionStyle.flexShrink).toBe('0')
      expect(sectionStyle.alignItems).toBe('center')
      expect(sectionStyle.columnGap).toBe('12px')
    }
  })

  it('leaves the arrangement and the theme\'s gap to the app with \'none\'', async () => {
    // in a cascade layer, as Tailwind's utilities are, so they'd lose to any unlayered theme class
    injectCss(`
      @layer utilities {
        .test-toolbar { display: flex; flex-direction: column; gap: 2px }
        .test-section { display: flex; gap: 1px }
      }
    `)
    const { toolbarEl, sectionEls } = await renderToolbar({
      toolbarLayout: 'none',
      borderlessX: true,
      toolbarClass: 'test-toolbar',
      toolbarSectionClass: 'test-section',
    })

    const toolbarStyle = getComputedStyle(toolbarEl)
    expect(toolbarStyle.flexDirection).toBe('column')
    expect(toolbarStyle.flexWrap).toBe('nowrap')
    expect(toolbarStyle.justifyContent).toBe('normal')
    expect(toolbarStyle.rowGap).toBe('2px')
    expect(toolbarStyle.paddingLeft).toBe('12px') // the theme's borderless padding is the toolbar's inset, not its layout
    expect(getComputedStyle(sectionEls[0]).columnGap).toBe('1px')
    expect(getComputedStyle(sectionEls[0]).flexShrink).toBe('1')
  })

  it('passes the layout to the toolbar and section class generators', async () => {
    for (const layout of ['wrap', 'none'] as const) {
      const toolbarClass = vi.fn(() => '')
      const headerToolbarClass = vi.fn(() => '')
      const footerToolbarClass = vi.fn(() => '')
      const toolbarSectionClass = vi.fn(() => '')
      await renderToolbar({
        toolbarLayout: layout,
        footerToolbar: { start: 'title' },
        toolbarClass,
        headerToolbarClass,
        footerToolbarClass,
        toolbarSectionClass,
      })

      expect(toolbarClass).toHaveBeenCalledWith(expect.objectContaining({ layout }))
      expect(headerToolbarClass).toHaveBeenCalledWith(expect.objectContaining({ layout }))
      expect(footerToolbarClass).toHaveBeenCalledWith(expect.objectContaining({ layout }))
      expect(toolbarSectionClass).toHaveBeenCalledWith({ name: 'start', layout })
      expect(toolbarSectionClass).toHaveBeenCalledWith({ name: 'end', layout })
    }
  })

  it('defaults to \'none\' without a theme', async () => {
    const toolbarSectionClass = vi.fn(() => '')
    const calendar = new Calendar(appendTestElement(document.createElement('div')), {
      plugins: [dayGridPlugin, testPlugin],
      initialDate: '2024-05-14',
      toolbarSectionClass,
    })
    onTestFinished(() => calendar.destroy())
    calendar.render()
    await waitForSettle()

    expect(toolbarSectionClass).toHaveBeenCalledWith(expect.objectContaining({ layout: 'none' }))
    expect(getComputedStyle(queryPart(calendar.el, 'toolbar')!).display).toBe('block')
  })
})
