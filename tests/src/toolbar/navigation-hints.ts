import zhCnLocale from '@fullcalendar/core/locales/zh-cn'
import { ToolbarWrapper } from '../lib/wrappers/ToolbarWrapper.js'
import { CalendarWrapper } from '../lib/wrappers/CalendarWrapper.js'

describe('navigation button hints', () => {
  pushOptions({
    locales: [zhCnLocale],
    initialDate: '2016-07-10',
    headerToolbar: { left: 'prev,next', center: 'title', right: '' },
  })

  for (const [locale, initialView, prev, next] of [
    ['en', 'multiMonthYear', 'Previous year', 'Next year'],
    ['zh-cn', 'multiMonthYear', '上一年', '下一年'],
    ['zh-cn', 'dayGridMonth', '上月', '下月'],
    ['zh-cn', 'timeGridWeek', '上周', '下周'],
    ['zh-cn', 'timeGridDay', '上一天', '下一天'],
    ['zh-cn', 'twoDay', '上一时段', '下一时段'],
  ]) {
    it(`labels prev and next for ${locale} in ${initialView}`, () => {
      const calendar = initCalendar({
        locale,
        initialView,
        views: { twoDay: { type: 'dayGrid', duration: { days: 2 } } },
      })
      expect(getTitles(new CalendarWrapper(calendar).toolbar, 'prev', 'next')).toEqual([prev, next])
    })
  }

  it('uses year hints for the fixed year buttons in month view', () => {
    const calendar = initCalendar({
      locale: 'zh-cn',
      initialView: 'dayGridMonth',
      headerToolbar: { left: 'prevYear,nextYear', center: 'title', right: '' },
    })
    expect(getTitles(new CalendarWrapper(calendar).toolbar, 'prevYear', 'nextYear')).toEqual(['上一年', '下一年'])
  })

  it('uses neutral text without icons and navigates by year when clicked', () => {
    const calendar = initCalendar({
      locale: 'zh-cn',
      initialView: 'multiMonthYear',
      buttonIcons: false,
    })
    const toolbar = new CalendarWrapper(calendar).toolbar
    const prev = toolbar.getButtonEl('prev') as HTMLButtonElement
    const next = toolbar.getButtonEl('next') as HTMLButtonElement

    expect([prev.textContent, next.textContent]).toEqual(['上一个', '下一个'])
    expect(toolbar.getTitleText()).toBe('2016年')
    next.click()
    expect(toolbar.getTitleText()).toBe('2017年')
    prev.click()
    expect(toolbar.getTitleText()).toBe('2016年')
  })

  it('honors buttonText and buttonHints overrides', () => {
    const calendar = initCalendar({
      locale: 'zh-cn',
      initialView: 'multiMonthYear',
      buttonText: { year: '年度', prev: '往前', next: '往后' },
      buttonHints: { next: '跳到下一$0' },
    })
    const toolbar = new CalendarWrapper(calendar).toolbar

    expect(toolbar.getButtonInfo('prev').text).toBe('往前')
    expect(toolbar.getButtonInfo('next').text).toBe('往后')
    expect(getTitles(toolbar, 'prev', 'next')).toEqual(['上年度', '跳到下一年度'])
  })
})

function getTitles(toolbar: ToolbarWrapper, ...names: string[]): string[] {
  return names.map((name) => toolbar.getButtonEl(name).getAttribute('title'))
}
