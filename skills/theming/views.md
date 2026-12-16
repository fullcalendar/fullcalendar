# View-Specific Styling

Companion reference to [SKILL.md](SKILL.md) covering day headers, day cells, the all-day row, `+N more` popovers, multi-month views, time grids, timelines and resource timelines, list views, the now indicator, and week numbers.

## Day headers and the today marker

- **When today's day number sits in a circle or badge, match its total height on every day.** Otherwise, navigating off the week containing today shrinks the header row (share the same `h-*`, or pair a taller badge with smaller vertical margins so total height stays equal):

  ```tsx
  dayHeaderContent={({ weekdayText, dayNumberText, isToday }) => (
    <>
      {weekdayText}
      {dayNumberText && (
        <span
          className={joinClassNames(
            'inline-flex h-6 items-center justify-center',
            isToday && 'w-6 rounded-full bg-(--today)',
          )}
        >
          {dayNumberText}
        </span>
      )}
    </>
  )}
  ```

- **If a design highlights today's weekday heading in a month view, derive it from `view` and `dow`.** Month-view column headers represent days of the week rather than individual dates, so `isToday` is always `false` there:

  ```tsx
  dayHeaderClass={({ dow, inPopover, view }) => {
    const showsToday =
      view.currentStart.getTime() <= currentTime &&
      currentTime < view.currentEnd.getTime()
    // Temporal counts Sunday as 7; FullCalendar's `dow` counts it as 0
    const todayDow =
      ZonedDateTimeFns.dayOfWeek(toZoned(currentTime, timeZone)) % 7
    return !inPopover && showsToday && dow === todayDow && 'font-semibold'
  }}
  ```

  _(See [Dates and time zones](dates-and-locales.md#dates-and-time-zones) for `toZoned` and `currentTime`.)_

## Day-grid cells

- **Keep month-cell events below the day number, never beside it.** Multi-day bars span into following days and would cover their day numbers; tell the design's owner why.
- **If a design labels the 1st of a month (`"Mar 1"`) in a single-month view, format it yourself in `dayCellTopContent` (scoped to `dayGridMonth`).** FullCalendar applies `monthStartFormat` only when a view's range spans multiple months (not in `dayGridMonth`). Scope the override so it doesn't replace `monthStartFormat` in multi-month day grids or alter `multiMonth` views, return `text` on other days (preserving CJK suffixes like `"2日"`), and memoize the formatter per `(locale, tz)` (using `localeOf` from [Locales and translated strings](dates-and-locales.md#locales-and-translated-strings) and `timeZoneOf` / `toZoned` from [Dates and time zones](dates-and-locales.md#dates-and-time-zones)):

  ```tsx
  const locale = localeOf(options)
  const tz = timeZoneOf(timeZone)
  const monthStartFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        timeZone: tz,
      }),
    [locale, tz],
  )

  views={{
    dayGridMonth: {
      dayCellTopContent: ({ date, text }) => {
        if (toZoned(date, tz).day !== 1) return text
        return (
          <span>
            {monthStartFmt.formatToParts(date).map((part, i) => (
              <span
                key={i}
                className={
                  part.type === 'month'
                    ? 'font-semibold'
                    : undefined
                }
              >
                {part.value}
              </span>
            ))}
          </span>
        )
      },
    },
  }}
  ```

- **Guard fixed circular widths on `dayCellTopInnerClass` when a cell can show multi-part text (`"Mar 1"`).** In views whose range spans multiple months, apply a fixed `w-*` only when `text === dayNumberText` and fall back to horizontal padding (`px-*`) otherwise. In `dayGridMonth` with the custom `dayCellTopContent` above, FullCalendar's `text` is still just the day number, so check `toZoned(date, tz).day !== 1` (or use `min-w-*` with `px-*`).
- **Keep day-number spacing off a top-level `dayCellTopClass`.** A top-level `dayCellTopClass` leaks into the time grid's all-day row, which has no day number (see [The all-day row](#the-all-day-row) below). Either put day-number spacing on `dayCellTopInnerClass` (which the all-day row doesn't render), or scope `dayCellTopClass` / `dayCellBottomClass` under both `views.dayGrid` and `views.multiMonth`.

## The all-day row

- **Let the app control `allDaySlot`.** A setting in `views.timeGrid` overrides the app's
  top-level value. Style the row even when initially hidden. Check `allDayHeader*`,
  `allDayDividerClass`, and the row's day cells and events with it enabled.

- **Space the all-day row with `views.timeGrid`'s `dayCellTopClass` / `dayCellBottomClass`, leaving room to click under the last event.** Give the time grid's `dayCellBottomClass` a clickable strip (`min-h-3` or `min-h-4`) so busy all-day cells still have empty space to click or drag-select:

  ```tsx
  const dayGridCells = {
    dayCellTopClass: 'px-2 pt-2 pb-1',
    dayCellBottomClass: 'min-h-0.5',
  }

  rowEventClass="mb-1"
  rowMoreLinkClass="mb-1"

  views={{
    dayGrid: dayGridCells,
    multiMonth: dayGridCells,
    timeGrid: {
      dayCellTopClass: 'min-h-1.5',
      dayCellBottomClass: 'min-h-3',
    },
  }}
  ```

- **Make an empty all-day row one slot tall, or as tall as a row with one event.** Day cells can't take a `min-height`, so set the height with the line height and vertical margin on `allDayHeaderInnerClass`. When narrow (`isNarrow`), neither is required: the smaller label and events leave too little room to hold either. Pick one:
  - **Slot height:** with no events, the row is exactly one time grid slot tall, so it reads as another slot. A row with one event is at least 4px taller, so the change looks intentional. Where the hour labels set a slot's height, give both labels the same vertical margin and text size:

    ```tsx
    // same vertical margin and text size as slotHeaderInnerClass, which sets
    // the slot's height: change the two together
    allDayHeaderInnerClass="my-2 text-xs"
    ```

  - **No jump:** the row is the same height with or without an event. Set an explicit line height and vertical margin totaling one event plus the top/bottom space around it:

    ```tsx
    // 16px line + 12px top/bottom = 40px
    // (matches top space + one event + bottom space)
    allDayHeaderInnerClass="my-3 text-xs/4"
    ```

  **Don't** put `min-h-*` on `allDayHeaderInnerClass`: a shorter label sits off-center.

- **Style the scrollbar filler (`fillerClass`) beside the all-day row.** When scrollbars take up width, an unstyled filler leaves a jagged gap beside cut-off all-day events. Give it a border beside the all-day row (and either a border or `border-transparent` in the header):

  ```tsx
  fillerClass={({ inTableHeader }) =>
    joinClassNames(
      'border',
      inTableHeader ? 'border-transparent' : 'border-(--line)',
    )
  }
  ```

## The `+N more` link and popover

- **When enabling `dayMaxEvents` in month views, prefer `true`** (unless the design specifies a fixed count) so FullCalendar fits events to the row height and keeps week rows equal height. _(To customize `moreLinkText` without overwriting other locales, see [Locales and translated strings](dates-and-locales.md#locales-and-translated-strings).)_
- **Make the `+N more` link as tall as a single-line event** so adjacent days' event levels stay aligned: match `rowEventClass` / `rowEventInnerClass`'s line height, vertical padding, and vertical margin on `rowMoreLinkClass` / `rowMoreLinkInnerClass` (plus `border-y border-transparent` if events have borders; skip this for multi-part card events).
- **Give `columnMoreLinkClass` and timeline `rowMoreLinkClass` opaque backgrounds.** Unlike day-grid `+N more` links, time-grid and timeline links sit on top of events and gridlines—use an opaque fill (or mix a tint toward `--bg` as in [Event colors](SKILL.md#event-colors)) so lines don't show through.
- **Give `columnMoreLinkClass` and timeline `rowMoreLinkClass` the same separation as events.** Match overlapping column events' ring and bottom gap on `columnMoreLinkClass`, and add end/bottom margins on timeline `rowMoreLinkClass`:

  ```tsx
  columnMoreLinkClass="mb-px ring ring-(--bg)"
  views={{
    timeline: {
      rowMoreLinkClass: 'me-px mb-px',
    },
  }}
  ```

- **Keep events styled identically in the popover; add extra room through `dayCellInnerClass` (`inPopover`).** Style the popover heading with `dayHeader*` (`inPopover`), position its close button `absolute` in a corner (FullCalendar stacks the popover header as a column), and pad the heading's end with logical `pe-*` (not `pr-*`, so RTL matches `end-*`) past the button so the date stops short of it. If your column headers are `'center'` or `'end'` aligned, branch `dayHeaderAlign` on `inPopover` (or pad both sides with `px-*` to keep it centered):

  ```tsx
  dayHeaderAlign={({ inPopover }) => (inPopover ? 'start' : 'end')}
  dayHeaderInnerClass={({ inPopover }) =>
    inPopover ? 'py-2 ps-3 pe-10' : 'px-2 py-1.5'
  }
  dayCellInnerClass={({ inPopover }) => inPopover && 'pt-2 pb-1'}
  popoverCloseClass="absolute top-1.5 end-1.5 …"
  ```

## Multi-month views

Multi-month views always cap rows with `+N more` and never expand week rows.

- **Branch on `multiMonthColumns === 1` (stacked) vs. `multiMonthColumns > 1` (card grid).** FullCalendar switches between a vertical stack of full-width months and a multi-column grid depending on container width (`singleMonthMinWidth` and `multiMonthMaxColumns`), changing stickiness, borders, and nav links:
  - **1-column stack (`multiMonthColumns === 1`):** both the month header and weekday header stick on scroll, and month titles are _not_ nav links (`hasNavLink` is `false`). Give both headers an opaque background and separate stacked months with a bottom border.
  - **Multi-column grid (`multiMonthColumns > 1`):** neither header sticks, and month titles become nav links when `navLinks` is on (`hasNavLink` is `true`). Space month cards with margin on `singleMonthClass` (there is no grid-gap option).

  ```tsx
  singleMonthClass={({ multiMonthColumns, isLast }) =>
    joinClassNames(
      multiMonthColumns > 1 && 'm-4',
      multiMonthColumns === 1 && !isLast && 'border-b border-(--line)',
    )
  }
  singleMonthHeaderClass={({ multiMonthColumns }) =>
    multiMonthColumns > 1
      ? 'pb-2'
      : 'border-b border-(--line) bg-(--bg)'
  }
  singleMonthHeaderInnerClass={({ hasNavLink }) =>
    hasNavLink && 'hover:bg-(--hover)'
  }
  ```

- **Match `dayHeaderDividerClass` and `tableHeaderClass` to how multi-column cards are framed:**
  - When framing just the grid with `tableBodyClass` at `multiMonthColumns > 1`, omit `dayHeaderDividerClass` so it doesn't double up with the grid's top border.
  - When weekday labels sit on a tinted `viewClass` canvas above crisp month cards, apply `tableHeaderClass`'s opaque background only at `multiMonthColumns === 1` (where it sticks).

  ```tsx
  views={{
    multiMonth: {
      dayHeaderDividerClass: ({ multiMonthColumns }) =>
        multiMonthColumns === 1 && 'border-b border-(--line)',
      tableBodyClass: ({ multiMonthColumns }) =>
        multiMonthColumns > 1 &&
        'overflow-hidden rounded border border-(--line)',
    },
  }}
  ```

## Time grids

- **A time grid's `slotHeader*` label is pinned to the top of its slot.** To center a label on the hour line, offset `slotHeaderInnerClass` with `relative -top-*`, set to its top margin plus half its line height, and hide `isFirst` so the top label isn't clipped. Set the offset again wherever the margin or text size changes. A timeline's time labels use the same technique with `relative -start-*`. Centering or bottom-aligning labels inside their slot isn't supported cleanly yet—avoid it:

  ```tsx
  views={{
    timeGrid: {
      slotHeaderInnerClass: ({ isFirst, isNarrow }) =>
        joinClassNames(
          'relative my-2 px-2',
          // 8px margin + half the line height (12px or 16px)
          isNarrow ? '-top-3.5 text-[10px]/3' : '-top-4 text-xs',
          isFirst && 'hidden',
        ),
    },
  }}
  ```

- **Never hard-code the width of the time axis. Use a minimum width with padding.** FullCalendar sizes the axis to its widest label, so a fixed `w-*` overflows in longer locales. If the design shows a now label in the axis, match `min-w-*` and horizontal padding on `nowIndicatorHeaderClass` so it lines up with the hour labels (to style AM/PM apart in `slotHeaderContent`, see [Locales and translated strings](dates-and-locales.md#locales-and-translated-strings)):

  ```tsx
  slotHeaderClass="justify-end"
  slotHeaderInnerClass="min-w-18 px-2 text-end"
  nowIndicatorHeaderClass="min-w-18 px-2 …"
  ```

- **Separate overlapping column events with `ring ring-(--bg)`, unless every event has a full contrasting border** (a one-sided accent bar doesn't count). Overlapping events paint on top of each other so margins can't separate them; apply the ring to every event (not keyed on `level`, since `slotEventOverlap: false` puts them side by side):

  ```tsx
  columnEventClass="ring ring-(--bg)"
  ```

- **Inset a time grid's lane on `dayLaneInnerClass`, not with side margins on every event.** Side margins on events shrink crowded overlapping events disproportionately; inset the lane once (at least `1px` when events use a ring so it doesn't cover the lane's left border; use `ms-px me-3` or similar when leaving a right-hand click strip):

  ```tsx
  dayLaneInnerClass={({ isNarrow }) => (isNarrow ? 'mx-px' : 'mx-0.5')}
  ```

- **Make time-grid fills translucent so hour lines show through.** Non-business hours, background events, and `highlightClass` paint in the day lane _in front of_ the time slots (higher z-index), so opaque fills erase the hour lines.

## Timelines and resource timelines

- **Identify resource columns by `info.field` or `info.index`.** Header and cell callbacks get
  the original position in `resourceColumns`, even when groups move to the front. A missing field
  defaults to `'title'`. The spanning resource header has `level: 1` and omits both fields.
  Individual column headers have `level: 0`. See
  [resource column headers](https://fullcalendar.io/docs/resource-column-header-render-hooks.md).

- **Differentiate timeline header tiers with `level` and `isTime`.** `level` counts up from `0` at the bottom tier; FullCalendar only makes `level > 0` sticky (a stuck day/month header stays valid while scrolling; a stuck `"5:00"` wouldn't), and `isTime` is true only on a time scale's bottom tier:
  - **Time labels (`isTime`):** if the design places time labels on their tick lines rather than inside slot header cells, nudge only `isTime` labels with `relative -start-3` / `-start-4` (never a negative margin, which breaks FullCalendar's sticky-centering measurements) and hide `isFirst`.
  - **Non-time tiers (`!isTime`):** keep cell-like with `slotHeaderAlign` and `slotHeaderSticky` (see [structural CSS](SKILL.md#fullcalendars-structural-css) on keeping `overflow-hidden` off tiers above `level` 0).
- **Leave clickable room under timeline lane events with `resourceLaneBottomClass` / `timelineBottomClass`.** Gate `resourceLaneBottomClass` on `options.eventOverlap` (when overlap is disabled, events don't stack downward). Optionally match `resourceLaneTopClass` / `timelineTopClass` to each event's bottom margin to center the stack:

  ```tsx
  views={{
    timeline: {
      rowEventClass: 'mb-1',
      resourceLaneTopClass: 'h-1',
      resourceLaneBottomClass: ({ options }) =>
        options.eventOverlap && 'h-3',
    },
  }}
  ```

- **Space the resource expander with `resourceIndentClass`—it always comes first.** FullCalendar places the expander before the resource name, strips its margins, and measures it to indent child rows. Accept the leading position, and adjust horizontal spacing with `resourceIndentClass` (including a negative end margin if a padded expander sits too far from the label) or inside `resourceExpanderContent`.
- **Position and size `resourceColumnResizerClass` so resource columns can be resized, even when the design shows no handle.** FullCalendar only sets `z-index` and the `col-resize` cursor on the handle between two resource columns, so without a position and width it has no strip to grab. It renders only between columns, never after the last (the divider beside the timeline, `resourceColumnDividerClass`, has a strip of its own), so set it even when the design has one column, for the app that adds a second:

  ```tsx
  resourceColumnResizerClass="absolute inset-y-0 -end-[3px] w-[5px]"
  ```

  Where no line separates the columns, draw one while the handle is hovered, since nothing else shows that the edge can be dragged:

  ```tsx
  const RESIZER_HOVER_LINE =
    'after:absolute after:inset-y-0 after:start-[2px] after:w-px ' +
    'hover:after:bg-(--accent)'

  resourceColumnResizerClass={
    `absolute inset-y-0 -end-[3px] w-[5px] ${RESIZER_HOVER_LINE}`
  }
  ```

## List views

List views don't use `table*` wrappers—they render their own hierarchy (leaving `listDayClass` and `listDayHeaderClass` free of forced flex layout):

```text
listDaysClass
└─ listDayClass
   ├─ listDayHeaderClass
   │  └─ listDayHeaderInnerClass (level 0, level 1)
   └─ listDayBodyClass
      └─ listItemEvent*

// when empty:
noEventsClass
└─ noEventsInnerClass
```

- **Account for sticky day headers in your `listDayClass` layout.** FullCalendar sets `position: sticky; top: 0 !important` on `listDayHeaderClass`, and `tableHeaderSticky` doesn't reach list headers—use `static!` to let them scroll:
  - **Side-by-side (date column beside events):** add `items-start` on `listDayClass` so `listDayHeaderClass` doesn't stretch to `listDayBodyClass`'s height and stop sticking.
  - **Stacked (banner above events):** give `listDayHeaderClass` an opaque background so scrolling events don't show through behind it.
- **Style both heading parts with `level` (`0` and `1`), and don't assume which holds the day number.** `listDayHeaderInnerClass` runs for `level === 0` (`listDayFormat`, tabbable nav link) and `level === 1` (`listDayAltFormat`, clickable when `navLinks` is on, not tabbable). Default formats swap between `listWeek` (weekday first, date second) and `listMonth`/`listYear` (date first, weekday second), and `listDay` omits `level === 1`—so if you style a circular day number, set `listDayFormat` explicitly or guard fixed widths with `text === dayNumberText`.
- **Scope list-view event styles under `views.list.listItemEvent*`** so they stay separate from compact day-grid list items (in list view, dragging, resizing, and event z-indexes are off).
- **To place a dot or color bar _between_ time and title without custom `eventContent`, dissolve `listItemEventInnerClass` with `contents` and order the time first.** FullCalendar doesn't lock `display` on `listItemEventInnerClass`, so `display: contents` makes time, `before`, and title siblings in the outer row (see [Event hierarchy and `eventContent`](SKILL.md#event-hierarchy-and-eventcontent)):

  ```tsx
  views={{
    list: {
      listItemEventBeforeClass: 'w-1.5 rounded-full bg-(--fc-event-color)',
      listItemEventInnerClass: 'contents',
      listItemEventTimeClass: 'order-[-1] …',
    },
  }}
  ```

- **Style the empty state with `noEventsClass` and `noEventsInnerClass`.** FullCalendar sets `flex-grow` on `noEventsClass`, so center the message there and pad `noEventsInnerClass`.

## The now indicator

Where FullCalendar positions the now indicator's three elements by default in each view:

| View           | Line (`nowIndicatorLineClass`)        | Dot (`nowIndicatorDotClass`)                           | Header (`nowIndicatorHeader*`)                  |
| -------------- | ------------------------------------- | ------------------------------------------------------ | ----------------------------------------------- |
| **Time grids** | Horizontal across today's column only | Inside today's column, at its left edge (right in RTL) | In the time axis, at the current time's Y       |
| **Timelines**  | Vertical across all resource rows     | At the body's top edge, at the current time's X        | In the top slot header, at the current time's X |

- **Check clipping and stacking.** The indicator stays in front of events. In time grids, keep
  the line inside today's column. An overhanging pseudo-element can clip at a scroll edge.
  Keep the dot inside the body, especially in the first column or against a timeline header. `nowIndicatorHeaderContent` gets only
  `date` and `view`. Format the time yourself. The header text can't be selected and doesn't
  contribute to the time axis width.

- **Center the dot and line on the current time.** FullCalendar anchors the line's top edge (time grids) or left edge (timelines) and the dot's top-left corner (top-right in RTL) directly at the time. Pull each back by half its thickness—using a border on a `size-0` box lets one number control both size and offset, and FullCalendar strips left/right borders and margins on the line in time grids (top/bottom in timelines) so one rule works in both views. Give the line and dot the same parity in whole pixels (even with even, odd with odd) so the dot centers cleanly on the line:

  ```tsx
  nowIndicatorLineClass="-m-px border-1 border-(--now)" // 2px line
  // 12px dot
  nowIndicatorDotClass="-m-[6px] border-6 border-(--now) size-0 rounded-full"
  ```

- **If the design shows a now label or marker on the axis, style `nowIndicatorHeaderClass` per view orientation.** FullCalendar renders it empty by default; when populated, center it along the view's time axis, align it with surrounding slot labels, and give it an opaque background with padding so it masks nearby labels:

  ```tsx
  views={{
    timeGrid: {
      // flex so -translate-y-1/2 centers the text (not an inherited line box);
      // match min-w/px with slotHeaderInnerClass; bg + py mask nearby labels
      nowIndicatorHeaderClass:
        'flex min-w-18 -translate-y-1/2 justify-end bg-(--bg) px-2 py-0.5',
    },
    timeline: {
      // center horizontally on the vertical now line
      // (or use symmetric -mx-* for a fixed-width marker)
      nowIndicatorHeaderClass:
        '-translate-x-1/2 rtl:translate-x-1/2 bg-(--bg) px-1.5',
    },
  }}
  ```

## Week numbers

- **Let the app control `weekNumbers`.** A value inside `views` wins over the app's top-level
  setting. Style both week-number placements and check them with the option enabled.

- **In day grids, position `inlineWeekNumberClass` absolutely opposite the day numbers—never build a fake column:**

  ```tsx
  // end-* when day numbers are at start; start-* when at end
  inlineWeekNumberClass="absolute end-2 top-2"
  ```

- **In time grids, if the design doesn't specify a week-number header, line `weekNumberHeaderClass` / `weekNumberHeaderInnerClass` up with the all-day label directly below it.** Take the values from your own all-day label, not from an example: the same `justify-*` on the outer class, and on the inner class the same horizontal margin/padding and text classes. The two texts should share an edge (or center) and a font:

  ```tsx
  // the all-day label, as you wrote it
  allDayHeaderClass="items-center justify-end"
  allDayHeaderInnerClass="my-3 px-2 text-xs text-(--muted)"

  // the same justify, px-2 and text classes (vertical spacing can differ)
  weekNumberHeaderClass="items-center justify-end"
  weekNumberHeaderInnerClass="px-2 text-xs text-(--muted)"
  ```

  If the label also uses `min-w-*` with a text alignment (such as `min-w-18 text-end`), copy those too, and keep the same `justify-*` on both outer classes so the two stay aligned when either text is wider than the minimum.

  **Don't** turn on `weekNumbers` to put a time zone or other content in the top-left corner: it is announced as the week-number column header and becomes a nav link in day views.
