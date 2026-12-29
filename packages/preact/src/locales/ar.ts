import { LocaleInput } from '../datelib/locale'

export default {
  code: 'ar',
  week: {
    dow: 6, // Saturday is the first day of the week.
    doy: 12, // The week that contains Jan 1st is the first week of the year.
  },
  direction: 'rtl',
  prevText: 'السابق',
  nextText: 'التالي',
  prevYearText: 'السنة السابقة',
  nextYearText: 'السنة التالية',
  todayText: 'اليوم',
  yearText: 'سنة',
  monthText: 'شهر',
  weekTextLong: 'أسبوع',
  dayText: 'يوم',
  listText: 'أجندة',
  closeHint: 'إغلاق',
  eventsHint: 'الأحداث',
  allDayText: 'اليوم كله',
  timedText: 'بتوقيت',
  moreLinkText: 'المزيد',
  noEventsText: 'لا توجد أحداث للعرض',
} as LocaleInput
