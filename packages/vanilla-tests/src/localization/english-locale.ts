import { describe, expect, it } from 'vitest'
import enLocale from 'fullcalendar/locales/en'
import allLocales from 'fullcalendar/locales-all'
import { initCalendar } from '../lib/calendar'
import { getMoreLinkEls } from '../lib/models/event-content'
import { queryParts } from '../lib/models/events'
import { waitForSettle } from '../lib/settle'

/*
The built-in English locale is exported, so an app changing some of English's text can spread it into
its own replacement and keep the rest, such as the hints and the short week label.
*/
describe('the exported English locale', () => {
  it('keeps the rest of English when spread into a replacement', async () => {
    const calendar = initCalendar({
      locales: [{ ...enLocale, moreLinkText: (num: number) => `${num} more` }],
      locale: 'en',
      initialView: 'dayGridMonth',
      initialDate: '2024-05-14',
      headerToolbar: { start: 'prev' },
      dayMaxEvents: 1,
      weekNumbers: true,
      events: [
        { title: 'A', start: '2024-05-14' },
        { title: 'B', start: '2024-05-14' },
        { title: 'C', start: '2024-05-14' },
      ],
    })
    await waitForSettle()

    expect(getMoreLinkEls(calendar.el)[0].textContent).toBe('2 more') // the replaced text
    expect(queryParts(calendar.el, 'button')[0].getAttribute('aria-label')).toMatch(/^Previous month$/i) // prevHint
    expect(queryParts(calendar.el, 'inlineWeekNumber')[0].textContent).toMatch(/^W\s?\d+$/) // weekTextShort
  })

  it('is in locales-all, without changing which locale comes first', () => {
    expect(allLocales[0].code).toBe('af') // the default locale when an app passes locales-all and no locale
    expect(allLocales.find((locale) => locale.code === 'en')).toBe(enLocale)
  })
})
