import { expect, it, onTestFinished, vi } from 'vitest'
import ICAL from 'ical.js'
import { IcalExpander } from '../../../icalendar/src/ical-expander/IcalExpander'

it.each([false, true])('scans VEVENTs only once (recurrence override present: %s)', (withOverride) => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//FullCalendar//Test//EN',
    'BEGIN:VEVENT',
    'UID:sync@calendar.test',
    'DTSTAMP:20260101T000000Z',
    'DTSTART:20260114T090000Z',
    'DURATION:PT1H',
    'RRULE:FREQ=DAILY;COUNT=2',
    'SUMMARY:Daily sync',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:lunch@calendar.test',
    'DTSTAMP:20260101T000000Z',
    'DTSTART:20260115T120000Z',
    'DURATION:PT1H',
    'SUMMARY:Lunch',
    'END:VEVENT',
    ...(withOverride ? [
      'BEGIN:VEVENT',
      'UID:sync@calendar.test',
      'DTSTAMP:20260101T000000Z',
      'RECURRENCE-ID:20260115T090000Z',
      'DTSTART:20260115T103000Z',
      'DURATION:PT1H',
      'SUMMARY:Moved sync',
      'END:VEVENT',
    ] : []),
    'END:VCALENDAR',
  ].join('\r\n')
  const getAllSubcomponents = vi.spyOn(ICAL.Component.prototype, 'getAllSubcomponents')
  onTestFinished(() => getAllSubcomponents.mockRestore())

  const { events, occurrences } = new IcalExpander({ ics }).between(new Date('2026-01-15'), new Date('2026-01-16'))

  expect(events.map((event) => event.summary)).toEqual(['Lunch'])
  expect(occurrences).toMatchObject([{ item: { summary: withOverride ? 'Moved sync' : 'Daily sync' } }])
  expect(getAllSubcomponents.mock.calls.filter(([name]) => name === 'vevent')).toHaveLength(1)
})
