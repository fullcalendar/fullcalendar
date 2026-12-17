import { LocaleInput } from '../datelib/locale'

/*
The built-in English locale, exported for an app that changes some of English's text. Spread it into
a locale of your own, which replaces the built-in one, rather than passing only the changed fields,
which would lose the rest of English's text.

Core's built-in en is this same object. This file imports only a type, so the locales/en entry carries
no core code.
*/

export const MINIMAL_RAW_EN_LOCALE = {
  code: 'en',
  week: {
    dow: 0, // Sunday is the first day of the week
    doy: 4, // 4 days need to be within the year to be considered the first week
  },
  direction: 'ltr' as ('ltr' | 'rtl'), // TODO: make a real type for this
  todayText: 'Today',
  prevText: 'Prev',
  nextText: 'Next',
  prevYearText: 'Prev year',
  nextYearText: 'Next year',
  yearText: 'Year',
  monthText: 'Month',
  weekTextLong: 'Week',
  dayText: 'Day',
  listText: 'List',
  closeHint: 'Close',
  eventsHint: 'Events',
  allDayText: 'All-day',
  timedText: 'Timed',
  moreLinkText: 'more',
  noEventsText: 'No events to display',
}

/*
Includes things we don't want other locales to inherit,
things that derive from other translatable strings.
*/
const RAW_EN_LOCALE = {
  ...MINIMAL_RAW_EN_LOCALE,

  // if a locale doesn't define this, fall back to weekTextLong, don't use EN
  weekTextShort: 'W',

  todayHint: (unitText: string, unit: string) => {
    return (unit === 'day')
      ? 'Today'
      : `This ${unitText}`
  },
  prevHint: 'Previous $0',
  nextHint: 'Next $0',
  viewHint: '$0 view',
  viewChangeHint: 'Change view',
  navLinkHint: 'Go to $0',
  moreLinkHint(eventCnt: number) {
    return `Show ${eventCnt} more event${eventCnt === 1 ? '' : 's'}`
  },
}

export default RAW_EN_LOCALE as LocaleInput
