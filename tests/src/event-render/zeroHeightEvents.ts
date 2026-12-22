import { CalendarWrapper } from '../lib/wrappers/CalendarWrapper.js'

describe('zero-height events', () => {
  pushOptions({
    initialView: 'timeGridWeek',
    initialDate: '2017-08-10',
    height: 300,
    headerToolbar: false,
    dayHeaders: false,
    allDaySlot: false,
    eventMinHeight: 0,
    scrollTime: '13:00:00',
  })

  it('renders events that follow zero-height events', () => {
    let events = [
      { title: 'Booking A', start: '2017-08-10T14:00:00', end: '2017-08-10T15:00:00' },
      { title: 'Pause 1', start: '2017-08-10T15:00:00', end: '2017-08-10T15:01:00' },
      { title: 'Booking B', start: '2017-08-10T15:01:00', end: '2017-08-10T16:14:00' },
      { title: 'Pause 2', start: '2017-08-10T16:14:00', end: '2017-08-10T16:15:00' },
      { title: 'Booking C', start: '2017-08-10T16:15:00', end: '2017-08-10T17:29:00' },
      { title: 'Pause 3', start: '2017-08-10T17:29:00', end: '2017-08-10T17:30:00' },
      { title: 'Booking D', start: '2017-08-10T17:30:00', end: '2017-08-10T18:44:00' },
      { title: 'Pause 4', start: '2017-08-10T18:44:00', end: '2017-08-10T18:45:00' },
      { title: 'Booking E', start: '2017-08-10T18:45:00', end: '2017-08-10T19:59:00' },
    ]
    let calendar = initCalendar({ events })
    let eventEls = new CalendarWrapper(calendar).getEventEls()
    let renderedTitles = eventEls.map((eventEl) => eventEl.querySelector('.fc-event-title').textContent)

    expect(renderedTitles.sort()).toEqual(events.map((event) => event.title).sort())
  })
})
