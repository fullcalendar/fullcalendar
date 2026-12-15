import { expectDayRange } from '../lib/ViewRenderUtils.js'

describe('other-month day numbers', () => {
  it('meet the minimum text contrast on the default light background', () => {
    initCalendar({
      initialView: 'dayGridMonth',
      initialDate: '2017-06-01',
      showNonCurrentDates: true,
    })

    const number = document.querySelector('.fc-day-other .fc-daygrid-day-number')!
    const dayTop = number.parentElement!
    const context = document.createElement('canvas').getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 1, 1)
    context.globalAlpha = Number(getComputedStyle(dayTop).opacity)
    context.fillStyle = getComputedStyle(number).color
    context.fillRect(0, 0, 1, 1)

    const [r, g, b] = Array.from(context.getImageData(0, 0, 1, 1).data, (channel) => {
      const srgb = channel / 255
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    })
    const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
    expect(1.05 / (luminance + 0.05)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('showNonCurrentDates', () => {
  pushOptions({
    showNonCurrentDates: false,
  })

  describe('when in month view', () => {
    pushOptions({
      initialView: 'dayGridMonth',
      initialDate: '2017-06-01',
    })

    it('does not render other months\' dates', () => {
      initCalendar()
      expectDayRange('2017-06-01', '2017-07-01')
    })
  })

  describe('when in week view', () => {
    pushOptions({
      initialView: 'timeGridWeek',
      initialDate: '2017-06-01',
    })

    it('has no effect', () => {
      initCalendar()
      expectDayRange('2017-05-28', '2017-06-04')
    })
  })

  it('works when disabling weekends and switching views', () => {
    initCalendar({
      weekends: false,
      initialView: 'dayGridMonth',
      initialDate: '2019-06-07', // only shows problem when start date is a weekend!
    })
    currentCalendar.next()
    currentCalendar.setOption('weekends', true)
    // no errors thrown, yay
  })

  it('works when switching views with same formal duration but different rendered duration', () => {
    initCalendar({
      initialView: 'listMonth', // something other than than dayGridMonth
      initialDate: '2019-01-01',
    })
    currentCalendar.changeView('dayGridMonth')
    expectDayRange('2019-01-01', '2019-02-01')
  })
})
