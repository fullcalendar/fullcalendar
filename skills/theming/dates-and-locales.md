# Dates, Times, and Locales

Companion reference to [SKILL.md](SKILL.md) covering date/time formatting, locales, Temporal helpers, `isPastAt`/`isFutureAt`, and day event counts.

## Formatting dates and times

- **Start with FullCalendar's date and time formats.** Render the callback's `text`, `timeText`, `weekdayText`, `dayNumberText`, and `monthText` so every locale gets proper ordering and names. FullCalendar extends `Intl.DateTimeFormat` with:

  | Option                      | Effect                                                                    |
  | --------------------------- | ------------------------------------------------------------------------- |
  | `meridiem`                  | `'lowercase'`, `'short'` (`"am"`), `'narrow'` (`"a"`), or `false` to drop |
  | `omitZeroMinute`            | `"9"` instead of `"9:00"`                                                 |
  | `omitCommas`, `forceCommas` | `", "` becomes `" "` (`"Sun 1/5"`), or the reverse                        |
  | `omitTrailing`              | drops trailing literals like `"."` after a day                            |
  | `weekdayJustify`            | `'start'` or `'end'`, moving the weekday to one end                       |
  | `week`                      | week number alone                                                         |

  FullCalendar drops the space before AM/PM (`"3AM"`). Use header `textParts` for custom spacing.
  In repeated renders, reuse a formatter. Calls to `formatDate` and `formatRange` each construct one.

- **Expect any formatted piece to be empty (`''`).** `weekdayText`, `dayNumberText`, `monthText`, and 24-hour AM/PM can all be `''`. Omit their wrapper and adjacent separators unless layout requires their space (like a day number's fixed height).

## Locales and translated strings

- **Use the calendar's locale when formatting dates yourself.** Derive it once from calendar options, memoize `Intl` formatters per locale, and assemble multi-part dates with `formatToParts` (not template strings):

  ```ts
  function localeOf({ locale, locales }: CalendarOptions): string {
    if (Array.isArray(locale)) return locale[0] || 'en'
    if (locale && typeof locale === 'object') return locale.code
    return locale || locales?.[0]?.code || 'en'
  }
  ```

- **Find AM/PM by the `dayPeriod` part in `textParts`.** Periods vary by locale (`"p.m."`, `"下午"`), can precede the time, and use narrow no-break spaces:
  - **Inline styling:** map `textParts` directly so locale order and spacing stay intact:

    ```tsx
    slotHeaderContent={({ textParts }) =>
      textParts.map((part, i) =>
        part.type === 'dayPeriod' ? (
          <span key={i} className="text-xs">
            {part.value}
          </span>
        ) : (
          part.value
        ),
      )
    }
    ```

  - **Detached or stacked AM/PM** (e.g. on a second line, or with custom spacing): use `splitDayPeriod` so you trim only the whitespace adjacent to `dayPeriod` (safe even with surrounding text or time zones) and honor `isDayPeriodFirst` in locales where AM/PM precedes the time:

    ```tsx
    const TIME_UNITS = new Set(['hour', 'minute', 'second', 'fractionalSecond'])
    type Part = { type: string; value: string }

    function splitDayPeriod(parts: Part[]) {
      const i = parts.findIndex((part) => part.type === 'dayPeriod')
      const join = (list: Part[]) => list.map((part) => part.value).join('')
      if (i < 0) {
        return {
          dayPeriodText: '',
          textWithoutDayPeriod: join(parts),
          isDayPeriodFirst: false,
        }
      }
      const isDayPeriodFirst = parts
        .slice(i + 1)
        .some((part) => TIME_UNITS.has(part.type))
      const before = join(parts.slice(0, i))
      const after = join(parts.slice(i + 1))
      return {
        dayPeriodText: parts[i].value,
        textWithoutDayPeriod: isDayPeriodFirst
          ? before + after.trimStart()
          : before.trimEnd() + after,
        isDayPeriodFirst,
      }
    }

    slotHeaderContent={({ text, textParts }) => {
      const { textWithoutDayPeriod, dayPeriodText, isDayPeriodFirst } =
        splitDayPeriod(textParts)
      if (!dayPeriodText) return text
      return (
        <span
          className={joinClassNames(
            'flex items-end',
            isDayPeriodFirst ? 'flex-col-reverse' : 'flex-col',
          )}
        >
          <span>{textWithoutDayPeriod}</span>
          <span className="text-xs">{dayPeriodText}</span>
        </span>
      )
    }}
    ```

  Event times don't expose `textParts` yet—format them with `Intl.DateTimeFormat(locale, { ... }).formatToParts(...)` using standard `Intl` options.

- **Use FullCalendar's translated strings.** Render `info.text` in `allDayHeaderContent`,
  `moreLinkContent` and `noEventsContent`. More links also expose `longText` and `numericText`.
  Elsewhere, read the option with `view.getOption('allDayText')`, for example. Setting that
  option on the calendar changes it for every locale. To change only English, spread the built-in
  locale so hints and week labels survive. Define the custom locale outside the component or
  memoize it. You can pass the array inline.

  ```tsx
  import enLocale from '@fullcalendar/react/locales/en'

  const customEnglish = {
    ...enLocale,
    moreLinkText: (num: number) => `${num} more`,
  }

  <FullCalendar locales={[customEnglish]} />
  ```

- **Format durations with `Intl.NumberFormat` in the calendar's locale.** A resource's `` `${n} days` `` stays English in every locale; a unit format translates and pluralizes it, for the standard units such as `'day'`, `'hour'` and `'minute'`:

  ```tsx
  const locale = localeOf(options)
  const days = useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        style: 'unit',
        unit: 'day',
        unitDisplay: 'short',
      }),
    [locale],
  )

  <span>{days.format(n)}</span> // "4 days", "4 日", "4 Tg."
  ```

## Dates and time zones

- **Use `temporal-polyfill`'s function API (`temporal-polyfill/fns/*`), not legacy `Date` methods or `{ Temporal }`.** `temporal-polyfill` is already a FullCalendar v7 peer dependency, and `/fns/*` imports are tree-shakable:

  ```ts
  import * as InstantFns from 'temporal-polyfill/fns/Instant'
  import * as ZonedDateTimeFns from 'temporal-polyfill/fns/ZonedDateTime'
  ```

- **Convert callback `Date`s once into the calendar's resolved IANA `timeZone`.** For day cells, day lanes and dated day headers, `date` represents midnight in the calendar's zone—reading it in UTC shifts east-of-UTC zones back a day. Because FullCalendar defaults `timeZone` to `'local'` (which throws in Temporal and `Intl.DateTimeFormat`), normalize it first. For weekday-only month headers, read `dow` or `weekdayText` instead:

  ```ts
  const timeZoneOf = (timeZone?: string) =>
    !timeZone || timeZone === 'local'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : timeZone

  const toZoned = (date: Date | number, timeZone?: string) =>
    InstantFns.toZonedDateTimeISO(
      InstantFns.fromEpochMilliseconds(
        typeof date === 'number' ? date : date.getTime(),
      ),
      timeZoneOf(timeZone),
    )
  ```

- **Use `isPast` and `isFuture` on events, or `isPastAt`/`isFutureAt` when day-based views need exact moments.** FullCalendar computes them differently by layout:

  | View layout  | Views                                                         | `isPast` / `isFuture`            |
  | ------------ | ------------------------------------------------------------- | -------------------------------- |
  | By time      | Time grids, lists, time-slot timelines                        | Exact moment (end / start)       |
  | By whole day | Day grids, all-day row, `+N more` popover, day-slot timelines | Whole days (midnight boundaries) |

  When day-based views must fade timed events the moment they end/start, compare against your own `currentTime` (epoch ms from `now` or a ticking state):

  ```tsx
  const isPastAt = (event: EventApi, isPast: boolean, currentTime: number) => {
    const end = event.end ?? event.start
    return (
      isPast || (!event.allDay && end !== null && end.getTime() <= currentTime)
    )
  }

  const isFutureAt = (
    event: EventApi,
    isFuture: boolean,
    currentTime: number,
  ) =>
    isFuture ||
    (!event.allDay &&
      event.start !== null &&
      event.start.getTime() >= currentTime)

  eventClass={({ event, isPast }) =>
    isPastAt(event, isPast, currentTime) && 'line-through'
  }
  ```

  _(Enable `forceEventDuration` if events without `end` should wait for the default duration before counting as past.)_

## Counting a day's events

- **Count a day's events yourself via `eventsSet` when a heading shows a count** (e.g. `"3 events"` on a list day), since no day render option receives events. Store FullCalendar's resolved `EventApi[]` from `eventsSet` (which covers `eventSources`, recurrences, transforms, and drags), compute `[dayStart, dayEnd)` with `ZonedDateTimeFns.addDays` so DST days stay exact, and skip non-foreground displays:

  ```ts
  const isForeground = (e: EventApi) =>
    e.display !== 'background' &&
    e.display !== 'inverse-background' &&
    e.display !== 'none'

  function countDayEvents(events: EventApi[], date: Date, timeZone?: string) {
    const day = ZonedDateTimeFns.startOfDay(toZoned(date, timeZone))
    const dayStart = day.epochMilliseconds
    const dayEnd = ZonedDateTimeFns.addDays(day, 1).epochMilliseconds
    return events.filter((e) => {
      if (!e.start || !isForeground(e)) return false
      const start = e.start.getTime()
      const end = e.end ? e.end.getTime() : start + 1
      return start < dayEnd && end > dayStart
    }).length
  }
  ```

  _(Note: this doesn't apply `nextDayThreshold`, and events without `end` are treated as 1 ms unless `forceEventDuration` is enabled.)_
