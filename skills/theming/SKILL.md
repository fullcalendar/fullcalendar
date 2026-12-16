---
name: theming
description:
  Build or refine a custom FullCalendar v7 theme from a design. Use for calendar layout,
  event styling, toolbar controls, typography, colors and interaction states across views.
---

# FullCalendar Theming Guide

Use FullCalendar's class and content options to style the parts of the calendar. The
[render hook index](https://fullcalendar.io/docs/render-hook-index.md) lists the options for each
part. Examples use React and Tailwind. Adapt the syntax, CSS and controller access to the app's
framework.

**Web Component.** Page CSS can't reach inside the shadow root. Keep the stock theme and its
style modules. Use [inherited styles, palette and size variables](https://fullcalendar.io/docs/web-component.md#styling)
on `<full-calendar>`, along with content options and inline styles. Skip the setup and
class-based styling below. Only palette forks are supported. For stock dark mode, set
`data-color-scheme="dark"` on the element or an ancestor. The `colorScheme` option only
affects elements inside the shadow root.

**Angular and Vue.** Use global CSS for calendar internals. Angular's default component styles
and Vue's `<style scoped>` miss those elements. In Vue you can also pass CSS module classes
through class options.

- **Starting from scratch.** Import `skeleton.css` outside CSS layers. Leave out the stock theme
  plugin and its styles for this calendar. The skeleton supplies structure. Your theme supplies
  the appearance, including event fills and keyboard focus.
- **Adapting an existing theme.** Use its variables and additive classes where they suffice.
  [Fork the theme](https://fullcalendar.io/docs/forking-themes.md) for changes to its own markup
  or conflicting utilities. In a component fork, `className` and `scopeClass` add to the theme's
  classes. Edit individual parts inside the fork to preserve their existing styling.

```ts
import FullCalendar, {
  joinClassNames,
  useCalendarController,
} from '@fullcalendar/react'
import '@fullcalendar/react/skeleton.css'
```

Most `*Class` options take a string or a callback returning a string or a falsy value. Combine
classes with `joinClassNames` or `clsx`. Use [`scopeClass`](#portaled-elements-and-z-index) for
a shared class string. Pass a root-only layout class through `className`.

## Working from a design

Identify the views and states the app needs. Tie differences to calendar state such as `isToday`
or to real app data. Ask about ambiguous distinctions before inventing fields. Flag any part of
the design FullCalendar can't reproduce.

Read the relevant sections before implementing each part.

| Design question                                                              | Where to look                                                                                                                          |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Which element owns a line, label or background?                              | [Structural CSS](#fullcalendars-structural-css) and [alignment](#aligning-headers-and-axis-labels)                                     |
| How do I style days, all-day rows, popovers, time axes, resources and lists? | [View-specific styling](views.md), including [the now indicator](views.md#the-now-indicator) and [week numbers](views.md#week-numbers) |
| How do I preserve date ranges, translated labels and time-zone boundaries?   | [Dates, times and locales](dates-and-locales.md), including [exact event times](dates-and-locales.md#dates-and-time-zones)             |
| How do I handle mixed event layouts and limited space?                       | [Events](#events) and [narrow columns](#narrow-columns)                                                                                |

Finish with [Verify the theme](#verify-the-theme).

## FullCalendar's structural CSS

`skeleton.css` sets many structural properties with `!important`, so conflicting classes silently do nothing. Inspect computed styles in DevTools whenever a class has no effect.

- **Don't force classes past the skeleton with `!` (`static!`, `hover:p-0!`).** It relies on unlayered skeleton imports and internal structure that can change—the one exception is `static!` on `listDayHeaderClass` to let [list-view](views.md#list-views) headers scroll.
- **Set `display` and `flex-direction` only where FullCalendar doesn't.** FullCalendar locks both with `!important` on many structural containers (such as cells, rows, popovers, and outer event elements); when you need to move a child inside one, position it with `absolute` instead (such as `popoverCloseClass`). Elsewhere—such as `*InnerClass` elements—layout is yours.
- **Check which elements own their stacking order.** Core locks table headers, events and now
  indicators. A nested z-index only orders siblings inside that context. A day cell can still use
  `relative z-10` to draw a border over its neighbors. See [popover stacking](#portaled-elements-and-z-index).
- **Keep `overflow-hidden` off events and any ancestor of a sticky element.** On events, `overflow-hidden` cuts off overhanging resize handles (pad contents clear of rounded corners instead) and traps sticky titles. Likewise, keep it off timeline header tiers above `level` 0, resource cells, and (with `height="auto"`) the calendar's root element. Clip text on the text element itself, or with `overflow-clip` on `*EventInnerClass`, which doesn't trap sticky titles (see "Lay out an event's time and title").
- **Space a stuck element's content off the edge with padding on that element.** FullCalendar sets the offset of every sticky element itself (`0`, a computed one for centered or stacked headers, or `slotHeaderSticky` in timelines), so a `top-*` or `start-*` class can't move it off the scroller's edge. On elements such as `*EventTitleClass`, `*MoreLinkInnerClass`, `listDayHeaderClass` and `singleMonthHeaderClass`, only their own padding keeps the text clear: margin, and padding on a parent (such as `*EventInnerClass` or `*MoreLinkClass`), stop counting once they're stuck.
- **Pad cells on `*InnerClass`; style the whole cell on `*Class`.** FullCalendar sets `padding: 0 !important` on outer cells (`dayHeaderClass`, `dayCellClass`, `slotHeaderClass`, `slotLaneClass`), so padding on them does nothing. Conversely, inner elements only shrink-wrap their content, so backgrounds, borders, and hover states belong on the outer cell.
- **Give grid cells, lanes and rows a full `border`; FullCalendar keeps one side of each, so every line has one owner.** It strips the top and bottom off grid cells, so a cell's `border` never draws a line between rows, and the first column, first slot or last row in a section loses its side too. List views strip nothing.
  - **Lines between columns, from the start side:** `dayCellClass`, `dayLaneClass`, `dayHeaderClass`, `resourceDayHeaderClass`, `resourceCellClass`, `resourceColumnHeaderClass`, and a timeline's `slotHeaderClass` and `slotLaneClass`.
  - **Lines between rows, from the bottom:** `dayRowClass` between a day grid's weeks, `slotHeaderRowClass` between a timeline header's tiers, `dayHeaderRowClass` between stacked header rows (dates over resources), `resourceHeaderRowClass` under a resource super-header, and in a resource timeline both halves of a row: `resourceRowClass` and `resourceLaneClass` (`resourceGroupHeaderClass` and `resourceGroupLaneClass` for a group).
  - **Lines between a time grid's slots, from the top:** its `slotLaneClass` and `slotHeaderClass`.
- **Distinguish major and minor grid lines with `isMajor` and `isMinor`.** FullCalendar sets `isMajor` on cells, lanes, and headers starting a new major group—such as resource/date boundaries in `resourceTimeGrid` and `resourceDayGrid`, or major unit boundaries in multi-day grids and timelines—so swap in a stronger border color on `dayHeaderClass`, `dayCellClass`, `dayLaneClass`, `resourceDayHeaderClass`, and timeline `slotHeaderClass` / `slotLaneClass`. On `slotLaneClass` and time-grid `slotHeaderClass`, `isMinor` marks unlabeled sub-slots (for lighter or dotted lines).
- **Style adjacent-month and inactive dates with `isOther` and `isDisabled`.** FullCalendar sets `isOther` on days from neighboring months in month views, and `isDisabled` on `dayCellClass`, `dayLaneClass`, and `dayHeaderClass` when a date falls outside `validRange` or when `showNonCurrentDates` is `false` (the default in `multiMonthYear`, producing blank leading/trailing cells).
- **Draw lines between calendar sections with divider options, not cell borders.** FullCalendar strips the sides of cells and rows that meet another section (the bottom of the header, against the body), so `border-b` on `dayHeaderClass` or on the last `dayHeaderRowClass` silently disappears there:
  - `dayHeaderDividerClass`: under day names, in every view (month included).
  - `allDayDividerClass`: under the all-day row.
  - `slotHeaderDividerClass`: beside a time grid's axis and under a timeline's header.
  - `resourceColumnDividerClass`: beside a timeline's resource area.
- **Use `tableHeaderClass`, `tableBodyClass`, and `tableClass` for whole-band backgrounds, shadows, and outer frames.** They apply to every grid view—day grids, time grids, timelines, and each month in [multi-month views](views.md#multi-month-views) (not list views):
  - **`tableHeaderClass`** wraps the entire header band and becomes `position: sticky` with `height="auto"` or in 1-column `multiMonth`. Give it an opaque background (`tableHeaderClass="bg-(--bg)"`) so scrolling rows don't show through behind sticky headers, and use it for whole-header borders or shadows (`border-y`, `shadow-sm`).
  - **`tableBodyClass`** wraps only the grid body below the header. Use it to frame or color just the cells while leaving headers open above them (such as `border rounded-sm overflow-hidden` on multi-column `multiMonth` cards, or a bordered month grid beneath unframed weekday names).
  - **`tableClass`** wraps header and body together—use it instead of `tableBodyClass` when an outer border should enclose both.
- **Hide a divider line with `border-transparent`, never by removing its border.** A divider's border is its whole width, so removing it in one band (such as the time axis line in the header) shifts that row's columns by 1px:

  ```tsx
  views={{
    timeGrid: {
      slotHeaderDividerClass: ({ inTableHeader, options }) =>
        joinClassNames(
          'border-e',
          // keep the header line when dayMinWidth enables horizontal scrolling
          inTableHeader && !options.dayMinWidth
            ? 'border-transparent'
            : 'border-(--line)',
        ),
    },
  }}
  ```

  The same goes between columns: if `dayCellClass` or `dayLaneClass` has a border, give `dayHeaderClass` the same border width (`border border-transparent` where the design shows no line), or the day headers drift off their columns.

## Aligning headers and axis labels

FullCalendar makes every labeled cell a flex container with `!important` direction and partial alignment (`justify-*` and `items-*` swap axes between column and row cells):

| Cell                                                                   | Flex dir | Horizontal                                                                                 | Vertical                                                                |
| ---------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| `dayHeaderClass`, `resourceDayHeaderClass`, timeline `slotHeaderClass` | `col`    | `dayHeaderAlign` / `resourceDayHeaderAlign` / `slotHeaderAlign` (never `items-*`/`text-*`) | `justify-*` on cell                                                     |
| `singleMonthHeaderClass`                                               | `col`    | `items-*` on cell (e.g. `items-center`)                                                    | `justify-*` on cell                                                     |
| `allDayHeaderClass`, `weekNumberHeaderClass`                           | `row`    | `justify-*` on cell                                                                        | `items-*` on cell                                                       |
| timeGrid `slotHeaderClass`                                             | `row`    | `justify-*` on cell (plus `text-end` on inner if using `min-w-*`)                          | Forced `flex-start` (always top; see [Time grids](views.md#time-grids)) |

- **`dayHeaderAlign`, `resourceDayHeaderAlign`, and `slotHeaderAlign` also accept a function,** such as `dayHeaderAlign={({ inPopover }) => (inPopover ? 'start' : 'center')}`.

## Portaled elements and z-index

The `+N more` popover and floating drag copy can render under `<body>`, outside the calendar's
ancestors. This affects day grids and all-day rows, plus time grids and timelines when dragging
off a valid target.

- **Share inherited styles through [scopeClass](https://fullcalendar.io/docs/scopeClass.md).**
  Give it a space-separated string. FullCalendar applies it to the root, popover and floating
  drag copy. Use it for CSS variables and inherited defaults like the font family. Apply the same
  class to app-owned menus and wrappers that need those styles.
- **Keep event text legible during a drag.** The floating copy gets `scopeClass` directly on the
  event element. A shared color or line height can override the event's own class there. Set
  event-specific text styles on `*EventInnerClass`.
- **Check dark mode outside the root.** Set CSS `color-scheme: dark` on the page or shared class
  for dark scrollbars. The calendar's `colorScheme` option sets a data attribute. It doesn't set
  the CSS property. Ensure dark selectors also match the popover and drag copy.
- **Stack the root and popover separately.** Position the root and set its z-index via
  `className` when needed. If app chrome covers the popover, raise it via `popoverClass`.
  Remove legacy `--fc-popover-z` declarations that take priority over the class.

```tsx
<FullCalendar
  scopeClass="team-calendar"
  className="relative z-10"
  popoverClass="z-50"
/>
```

## Toolbar and sizing

Choose the toolbar by what the app needs to render.

- **Use the built-in toolbar for buttons, custom elements and a plain title.** Configure
  `headerToolbar` or `footerToolbar`. Use [toolbarLayout](https://fullcalendar.io/docs/toolbarLayout.md)
  `'wrap'` for a wrapping row. With `'none'`, the default without a theme, supply the layout
  through `toolbarClass` and `toolbarSectionClass`. Use `info.name` to distinguish sections.
  In a reusable theme, add gaps only when `info.layout !== 'none'` so apps can supply their own.
- **Choose how to render icons.** With [buttonDisplay](https://fullcalendar.io/docs/buttonDisplay.md)
  set to `'auto'`, a button's own `iconContent` or `iconClass` makes it show an icon. A shared
  [buttonIconContent](https://fullcalendar.io/docs/buttonIconContent.md) slot or template alone
  doesn't. Set `buttons[name].display` to `'icon'` or `'icon-text'` for those buttons.
- **Register custom elements in `toolbarElements`.** Reference each name in the toolbar.
  Supply content in `toolbarElements[name]` or delegate to a shared
  [toolbarElementContent](https://fullcalendar.io/docs/toolbarElementContent.md) slot or template.
  For the shared renderer, use `toolbarElements: { search: true }` and branch on `info.name`.
- **Build the toolbar yourself** when controls live outside the calendar or need a custom
  hierarchy or multi-part title. In React, pass the same
  [controller](https://fullcalendar.io/docs/CalendarController.md) to the controls and calendar.
  Read `controller.view` with `?.` until the first render. Use `getButtonState()` for localized
  labels, hints and disabled states.

  ```tsx
  const controller = useCalendarController()
  const { today } = controller.getButtonState()

  return (
    <>
      <h2>
        {controller.view?.titleParts.map(({ type, value }, i) =>
          type === 'year' ? <strong key={i}>{value}</strong> : value,
        ) ?? '…'}
      </h2>
      <button
        onClick={() => controller.today()}
        disabled={today.isDisabled}
        aria-label={today.hint}
      >
        {today.text}
      </button>
      <FullCalendar controller={controller} headerToolbar={false} />
    </>
  )
  ```

  Render every `titleParts` value, including literals, to preserve date ranges and locale order.
  Use a placeholder until the view exists. Check [nav-link destinations](#nav-links) too.

- **Size the calendar with `height` or `contentHeight`, not row heights.** In a flex layout, a `grow` class on `<FullCalendar>` alone leaves views stuck at `aspectRatio`, while `height="100%"` directly on a flex child overflows if it can't shrink. Wrap `<FullCalendar height="100%" />` in a `min-h-0 grow` container inside an ancestor with a definite height (not `min-h-*` alone, or it collapses to `0px`):

  ```tsx
  <div className="flex h-dvh flex-col">
    <CalendarToolbar controller={controller} />
    <div className="min-h-0 grow">
      <FullCalendar controller={controller} height="100%" />
    </div>
  </div>
  ```

- **Set time-grid slot height with `slotMinHeight`.** A height class on `slotLaneClass` does nothing.

## Organizing options and `views` scoping

- **Build view-specific classes up, don't take them away.** Class options under `views` concatenate onto top-level classes rather than replacing them. Put shared styles (like border color) at the top level and differing sides in each view; do the same across branches in function-valued options (`inPopover ? 'border-b' : 'border'`, never `border` + `border-x-0 border-t-0`):

  ```tsx
  tableBodyClass="border-(--line)"
  views={{
    dayGrid: { tableBodyClass: 'border' },
    resourceTimeline: { tableBodyClass: 'border-t' },
  }}
  ```

- **View-specific options don't need to be nested under `views`.** Options that belong to only one view type (`allDayHeader*`, `allDayDividerClass`, `listDay*`) work at the top level. Scope an option under `views` when multiple views share it differently (like `dayCell*`, used in both [day-grid cells](views.md#day-grid-cells) and [the all-day row](views.md#the-all-day-row)).
- **`views.multiMonth` doesn't inherit from `views.dayGrid`.** They are sibling view types, so pass shared day-grid options (`rowEvent*`, `listItemEvent*`, `rowMoreLink*`, `dayCellTopClass`, `dayCellBottomClass`, `dayHeaderAlign`) to both.
- **Give every custom date range a named view of its own, never on a view type.** Setting `duration`, `dayCount`, or `visibleRange` on a type key (`views.resourceTimeline`) overrides stock views built on it, silently turning `resourceTimelineMonth` into the same duration. Keep type keys for shared options:

  ```tsx
  views={{
    resourceTimeline: {
      slotDuration: { days: 1 },
    },
    resourceTimelineTwoWeek: {
      type: 'resourceTimeline',
      duration: { weeks: 2 },
    },
  }}
  ```

  _(Exception: a single-view calendar can use the generic type as `initialView` with a top-level `duration`, which only affects views without their own duration.)_

- **Scope `dayHeaderFormat` and `titleFormat` to the view they're for.** Setting either at the top level or on a view type replaces per-view defaults underneath it—such as a day view's full weekday name or dated title (especially in `dayGridDay`, which shows no day number). Set them on specific views, or give day views their own. _(See [Formatting dates and times](dates-and-locales.md#formatting-dates-and-times) for FullCalendar's extended format options.)_

## Events

### Event hierarchy and `eventContent`

```text
*EventClass (div, or a when event.url)
├─ *EventBeforeClass          (optional; dot, bar, cut arrow, start resizer)
├─ *EventInnerClass           (flex-1; children replaced by eventContent)
│  ├─ *EventTimeClass         (only when timeText is non-empty)
│  └─ *EventTitleClass
└─ *EventAfterClass           (optional; cut arrow, end resizer)

// separate — does not inherit event*:
backgroundEventClass
└─ backgroundEventInnerClass  (children replaced by backgroundEventContent)
   └─ backgroundEventTitleClass
```

- **Style events by layout.** [Targeted event options](https://fullcalendar.io/docs/event-render-hooks.md)
  add classes from general to specific. Keep focus, selection and drag shadows on `eventClass`.
  Put shared fills, border colors and positioning on `blockEventClass`. Keep horizontal margins
  specific to the layout.
  - `rowEvent*` and `columnEvent*` inherit `event*` and `blockEvent*`. Rows cover day grids,
    all-day rows, popovers and timelines. Columns cover timed events in time grids.
  - `listItemEvent*` inherits `event*` alone. It covers day-grid dot events and list views.
  - `backgroundEvent*` is independent. Supply its own classes, content and color.
- **Match `eventDisplay` to the day-grid design.** Use `'block'` for bars throughout. Keep
  `'auto'` for timed single-day list items alongside all-day and multi-day bars. Branching only
  on `event.allDay` misclassifies timed events that span days.
- **Use `eventContent` when you need extra markup.** Try [CSS ordering and leading accents](#event-inner-layout)
  first. One content callback covers every foreground layout in the view, including mixed bars
  and list items. Scope it under `views` where possible. Return `true` to keep the default markup
  for an event. Returning `undefined` or `null` leaves it blank. Preserve `timeText`,
  `timeClass` and `titleClass` for formatting, styles and sticky positioning.

  ```tsx
  eventContent={({ event, timeText, timeClass, titleClass }) =>
    event.extendedProps.badge ? (
      <>
        {timeText && <div className={timeClass}>{timeText}</div>}
        <div className={titleClass}>
          {event.extendedProps.badge} {event.title}
        </div>
      </>
    ) : true
  }
  ```

- **Reset link defaults at low specificity.** An event with a URL renders as an anchor. In the
  base layer, reset color and text decoration on a class passed to `eventClass`. An ancestor
  selector like `.team-calendar a` misses the floating anchor when it carries both classes.

- **Mark recurring events in app data.** Pass a flag such as `extendedProps.recurring` if the
  design needs it. FullCalendar uses `groupId` for moving events together.

### Event colors

- **Color events by who picks the color:**
  - **The app or user picks any color** (per-calendar, per-project) and one formula derives every shade: set `eventColor` (and optionally `eventContrastColor`) as defaults, and `color` / `contrastColor` on events or sources. FullCalendar only sets `--fc-event-color` and `--fc-event-contrast-color` inline—your event classes still have to paint them (solid below, or tinted with `color-mix` in the next bullet):

    ```tsx
    eventColor="var(--event)"
    eventContrastColor="var(--event-contrast)"
    blockEventClass="bg-(--fc-event-color)"
    blockEventInnerClass="text-(--fc-event-contrast-color)"
    ```

  - **The design picks from a fixed set** (statuses, labels, or hand-tuned fills/dark shades): put a string ID in `extendedProps` (e.g. `status` or `colorId`) and map it to classes or icons in a lookup table.
- **Tint and fade events by mixing colors toward the background, not with `opacity`.** Translucent events let grid lines and hatching bleed through. Mix fill and border toward the main background, and mix text toward the faded fill (for exact-moment past/future checks in day grids, see [Dates and time zones](dates-and-locales.md#dates-and-time-zones)):

  ```tsx
  // derived tint (opaque against --bg)
  blockEventClass="bg-[color-mix(in_srgb,var(--fc-event-color)_12%,var(--bg))]"
  blockEventInnerClass="text-(--fc-event-color)"

  // fading a solid event when past
  blockEventClass={({ isPast }) =>
    isPast && 'bg-[color-mix(in_srgb,var(--fc-event-color)_50%,var(--bg))]'
  }
  ```

- **Style background events as translucent fills with `backgroundEventColor` and `backgroundEventClass`.** Like foreground events, FullCalendar only positions them and sets `--fc-event-color` (from the event's `color` or `backgroundEventColor`)—without a background in `backgroundEventClass`, they are invisible. Pair `backgroundEventColor` with a translucent `--fc-event-color` fill so per-event `color` works and grid lines show through, or apply a fixed fill or pattern such as hatching:

  ```tsx
  backgroundEventColor="var(--bg-event)"
  backgroundEventClass="bg-(--fc-event-color)/15"
  ```

- **Omit the fill on background events for text-only day annotations** (such as holiday names beside a day number), keyed on an `extendedProps` flag rather than `event.title`—filled background events can have titles too:

  ```tsx
  backgroundEventClass={({ event }) =>
    !event.extendedProps.annotation && 'bg-(--fc-event-color)/15'
  }
  ```

### Event inner layout

- **Draw a list-item dot or leading accent bar with `*EventBeforeClass` (`shrink-0`).** FullCalendar lays out row and list-item events as `flex-row` and sizes `*EventInnerClass` to the remaining width (`flex-1 min-w-0`), so the dot or bar stays fixed while the text shrinks cleanly beside it. `listItemEventBeforeClass` needs no resize handle; `rowEventBeforeClass` is also the start resize handle (see "When a leading bar is on `rowEventBeforeClass`, make the bar's `::before` the start handle"):

  ```tsx
  listItemEventBeforeClass="shrink-0 size-2 rounded-full bg-(--fc-event-color)"
  ```

- **Lay out an event's time and title so the second clips first, with no ellipsis.** Make `*EventInnerClass` (`rowEventInnerClass`, `columnEventInnerClass`, `listItemEventInnerClass`) flex. Use `overflow-hidden` on both parts (plus `whitespace-nowrap` on single-line parts)—skip `truncate`/`text-ellipsis` in day and time grids, which wastes space in narrow events—and keep backgrounds/borders off the second part so it leaves no sliver at zero width.

  Choose how the second part gives way based on browser support.

  - **Shrink weights** work in every browser FullCalendar supports, so the examples below use them. Give the part to keep `shrink-1` and the part to cut first `shrink-100`. The weights share the shortfall, so the first part can lose about a pixel while the second still shows.
  - **`overflow-clip` on `*EventInnerClass`** keeps the first part whole until the second is gone, and doesn't trap sticky titles as `overflow-hidden` would. Cap the first part with `flex-none max-w-full` (`max-h-full` in a column) in place of both weights. Use this only where the app supports `overflow: clip`.

    ```tsx
    rowEventInnerClass="flex flex-row items-center overflow-clip"
    rowEventTimeClass="flex-none max-w-full overflow-hidden whitespace-nowrap"
    rowEventTitleClass="ps-1 overflow-hidden whitespace-nowrap"
    ```

    **Don't** use the cap without `overflow-clip`: once the first part fills the event, the second part's padding is pushed past the event's edge, where it shows a sliver of text and catches clicks. Browsers without `overflow-clip` do the same.

  Either way, choose which part comes first:

  - **Time first (default):** keep `*TitleSticky` on (`true` by default) so the title sticks while scrolling, and pad the title itself rather than a parent, since only its own padding keeps its text off the edge while it's stuck (see "Space a stuck element's content off the edge" in [structural CSS](#fullcalendars-structural-css), and "Keep `overflow-hidden` off events" there):

    ```tsx
    rowEventInnerClass="flex flex-row items-center"
    rowEventTimeClass="shrink-1 overflow-hidden whitespace-nowrap"
    rowEventTitleClass="ps-1 shrink-100 overflow-hidden whitespace-nowrap"

    columnEventInnerClass="flex flex-col"
    columnEventTimeClass="shrink-1 overflow-hidden whitespace-nowrap"
    columnEventTitleClass="pt-1 shrink-100 overflow-hidden"
    ```

  - **Title first:** set `*TitleSticky={false}` (otherwise following content slides underneath it), swap the weights, and move the time after the title with `order-1` (plus `ms-auto` to push it to the far edge):

    ```tsx
    rowEventInnerClass="flex flex-row items-center"
    rowEventTitleClass="shrink-1 overflow-hidden whitespace-nowrap"
    rowEventTimeClass="order-1 shrink-100 overflow-hidden whitespace-nowrap"
    rowEventTitleSticky={false}

    columnEventInnerClass="flex flex-col"
    columnEventTitleClass="shrink-1 overflow-hidden"
    columnEventTimeClass="order-1 shrink-100 overflow-hidden whitespace-nowrap"
    columnEventTitleSticky={false}
    ```

  - **Title first only on short events:** when tall events put the time first and only one-line `isShort` events put the title first, reverse the weights along with the order. Set each part's weight in one option, such as `blockEvent*`, which covers row and column events (`isShort` is only ever true on a time grid's timed events):

    ```tsx
    // replaces the weights on rowEvent* and columnEvent* above
    blockEventTimeClass={({ isShort }) =>
      isShort ? 'order-1 shrink-100' : 'shrink-1'
    }
    blockEventTitleClass={({ isShort }) =>
      isShort ? 'shrink-1' : 'shrink-100'
    }
    ```

    **Don't** put one weight in `blockEvent*` and the opposite in `columnEvent*`: both classes land on the same element, and stylesheet order decides which wins.

    Keep `columnEventTitleSticky` on. It is a plain boolean, not a function of `isShort`, so turning it off unsticks the tall events' titles too, and in a one-line event nothing slides under the title anyway.

- **Adapt time-grid events to tight space with `isShort` and `isNarrow`.** Both flags are evaluated independently and can be true at once:
  - **`isShort`** (`<= eventShortHeight`): switch to one centered line (`flex-row items-center`) with the title first (the slot position already tells the time), tighter padding, and smaller text so events stay legible down to `eventMinHeight` (`15px`). Tune `eventShortHeight` to the height your multi-line layout needs, and test with a 15-minute event. Keep the title clipped in the short layout too (`min-w-0 overflow-hidden whitespace-nowrap`), with `shrink-1` on the title and `order-1 shrink-100` on the time so the time gives way first (see "Title first only on short events"): a one-line title that isn't clipped runs out of the event and over the next columns.
  - **Combining with `isNarrow`:** we recommend avoiding a 2×2 matrix—let `isShort` govern the layout, apply `isNarrow` padding only when `!isShort`, and share one compact text size for `isShort || isNarrow` (see [Narrow columns](#narrow-columns) for `dayNarrowWidth`):

  ```tsx
  columnEventInnerClass={({ isShort, isNarrow }) =>
    joinClassNames(
      'flex',
      isShort
        ? 'flex-row items-center gap-1 p-1'
        : joinClassNames('flex-col', isNarrow ? 'px-1' : 'px-2'),
      isShort || isNarrow ? 'text-[11px]/3' : 'text-xs',
    )
  }
  // add the order and shrink weights from "Title first only on short events"
  columnEventTimeClass={({ isShort, isNarrow }) =>
    joinClassNames(
      'overflow-hidden whitespace-nowrap',
      !isShort && (isNarrow ? 'pt-0.5' : 'pt-1'),
    )
  }
  // vertical padding goes on the title, not the inner element, so it
  // still counts while the title is stuck
  columnEventTitleClass={({ isShort, isNarrow }) =>
    joinClassNames(
      'overflow-hidden',
      isShort ? 'min-w-0 whitespace-nowrap' : isNarrow ? 'py-0.5' : 'py-1',
    )
  }
  ```

### Event spacing, ends, and resize handles

- **Keep at least 1px below every event.** FullCalendar places row events and back-to-back column events edge to edge; drop larger vertical margins to `mb-px` when `isNarrow`:

  ```tsx
  rowEventClass={({ isNarrow }) => (isNarrow ? 'mb-px' : 'mb-1')}
  columnEventClass={({ isEnd }) => isEnd && 'mb-px'}
  ```

- **Round, border, and inset only real starts and ends (`isStart`/`isEnd`).** Rounding a cut side makes a continuing bar look finished. Unless the design specifies a continuation graphic (below), leave cut sides flush—using real borders, not inset `box-shadow`, and no radius on `eventClass`. Layer these onto the same `rowEventClass` / `columnEventClass` options above, keeping horizontal side margins scoped per view so timelines stay aligned to their exact start times:

  ```tsx
  rowEventClass={({ isStart, isEnd }) =>
    joinClassNames(
      'border-y',
      isStart && 'rounded-s-lg border-s',
      isEnd && 'rounded-e-lg border-e',
    )
  }

  columnEventClass={({ isStart, isEnd }) =>
    joinClassNames(
      'border-x',
      isStart && 'rounded-t-lg border-t',
      isEnd && 'rounded-b-lg border-b',
    )
  }

  const dayRowEvents: ViewOptions = {
    rowEventClass: ({ isStart, isEnd }) =>
      joinClassNames(isStart && 'ms-1.5', isEnd && 'me-1.5'),
  }

  views={{
    dayGrid: dayRowEvents,
    multiMonth: dayRowEvents,
    timeGrid: dayRowEvents, // all-day row events
    timeline: {
      // no ms-*: bars align to their exact start time
      rowEventClass: ({ isEnd }) => isEnd && 'me-px',
    },
  }}
  ```

- **Put resize handles and cut-end indicators on `*EventBeforeClass` / `*EventAfterClass`.** FullCalendar only renders those elements when their `*Class` or `*Content` option returns something, and turns them into resize handles when `isStartResizable` / `isEndResizable` is true—**an end with no class can't be resized**, even when the design shows no handle. That includes the start: once the app sets `eventResizableFromStart`, dragging the start edge of an event with no before class moves it. Style each state:
  - **Resizable + selected:** visible touch handle (e.g. a dot on the edge for touch long-press resizing).
  - **Resizable + unselected:** invisible hover strip (`hidden … group-hover:block`) so it doesn't steal clicks from neighbors; FullCalendar supplies the resize cursor.
  - **Cut side (`!isStart` / `!isEnd`):** optional continuation arrow via `rowEventBeforeContent` / `AfterContent` (cut sides are never resizable).

  ```tsx
  const TOUCH_DOT =
    'size-2 rounded-full border border-(--fc-event-color) bg-(--bg)'

  const rowHandle = (edge: string, isSelected: boolean) =>
    isSelected
      ? `absolute top-1/2 ${edge} -mt-1 ${TOUCH_DOT}`
      : `absolute inset-y-0 ${edge} hidden w-2 group-hover:block`

  const columnHandle = (edge: string, isSelected: boolean) =>
    isSelected
      ? `absolute left-1/2 ${edge} -ml-1 ${TOUCH_DOT}`
      : `absolute inset-x-0 ${edge} hidden h-2 group-hover:block`

  blockEventClass="group relative"

  rowEventBeforeClass={({ isStart, isStartResizable, isSelected }) =>
    isStartResizable
      ? rowHandle('-start-1', isSelected)
      : !isStart && 'absolute inset-y-0 -start-2 w-2'
  }
  rowEventBeforeContent={({ isStart }) => !isStart && <StartArrow />}

  rowEventAfterClass={({ isEnd, isEndResizable, isSelected }) =>
    isEndResizable
      ? rowHandle('-end-1', isSelected)
      : !isEnd && 'absolute inset-y-0 -end-2 w-2'
  }
  rowEventAfterContent={({ isEnd }) => !isEnd && <EndArrow />}

  columnEventBeforeClass={({ isStartResizable, isSelected }) =>
    isStartResizable && columnHandle('-top-1', isSelected)
  }
  columnEventAfterClass={({ isEndResizable, isSelected }) =>
    isEndResizable && columnHandle('-bottom-1', isSelected)
  }
  ```

  Handle offsets measure from _inside_ the event's border (increase the offset for thicker borders). If you use protruding cut-end arrows (`-start-2`/`-end-2`), reserve matching side margin (`ms-2`/`me-2`) on `!isStart`/`!isEnd` in `rowEventClass` so they don't overhang adjacent cells.

- **When a leading bar is on `rowEventBeforeClass`, make the bar's `::before` the start handle.** FullCalendar turns the before element itself into the start resize handle, so a thin bar leaves only its own width to grab. Keep the bar and position a pseudo-element from it onto the event's edge—a press on a pseudo-element counts as a press on its element. The hover strip needs `group` on the event, as above:

  ```tsx
  const BAR_TOUCH_DOT =
    'before:top-1/2 before:-mt-1 before:size-2 before:rounded-full ' +
    'before:border before:border-(--fc-event-color) before:bg-(--bg)'
  const BAR_HOVER_STRIP =
    'before:inset-y-0 before:hidden before:w-2 group-hover:before:block'

  rowEventBeforeClass={({ isStart, isStartResizable, isSelected }) =>
    joinClassNames(
      isStart && 'w-1 shrink-0 bg-(--fc-event-color)',
      isStartResizable && 'relative before:absolute before:-start-1',
      isStartResizable && (isSelected ? BAR_TOUCH_DOT : BAR_HOVER_STRIP),
    )
  }
  ```

  Adjust three things to the bar:
  - **An inset bar:** add its inset to `before:-start-1` (a bar with `ms-1` takes `before:-start-2`), wherever the inset changes, such as under `isNarrow`.
  - **A bar shorter than the event:** replace `before:inset-y-0` with a negative inset (`before:-inset-y-1`) so the strip still spans the event.
  - **A faded bar:** fade it through its color (`bg-(--fc-event-color)/50`), since `opacity-*` fades the dot too.

  If only some views draw the bar, set the plain start handle from the rule above under the other views, not at the top level: a `*Class` option under `views` is joined onto the top-level one, so the plain handle's classes (`hidden`, `-start-1`, `w-2`, and the touch dot) would apply to the bar too.

## Nav links

- **Set destinations when `navLinks` is on.** Without matching day and week buttons in the
  built-in toolbar, links can open the first registered view for that duration. A date might
  open `dayGridDay` instead of `timeGridDay`. Set `navLinkWeekClick` when showing week numbers.

  ```tsx
  navLinkDayClick="timeGridDay"
  navLinkWeekClick="timeGridWeek"
  ```

- **Put shared nav-link styles on `navLinkClass` and per-link styles on each link's own `*Class` option.** Style nav-link states even if you leave `navLinks` off so they work when an app enables it. `navLinkClass` attaches to the same element as each link's individual class option:
  - `dayHeaderInnerClass`
  - `dayCellTopInnerClass`
  - `inlineWeekNumberClass`
  - `weekNumberHeaderInnerClass` (one-day time grids only)
  - `listDayHeaderInnerClass`
  - `singleMonthHeaderInnerClass`
  - `slotHeaderInnerClass` (timelines only)

  Use `navLinkClass` for styles shared across every nav link (such as keyboard focus or a common hover), and key per-link hover states on `hasNavLink`:

  ```tsx
  dayCellTopInnerClass={({ hasNavLink }) =>
    hasNavLink && 'hover:bg-(--hover)'
  }
  ```

- **The `*InnerClass` element is the nav link itself, so put `group` there to style a nested badge from `*Content`.** If the badge also takes the focus ring, add `outline-none` to the link when the badge renders (see [Keyboard focus](#keyboard-focus)):

  ```tsx
  dayHeaderInnerClass={({ hasNavLink, dayNumberText }) =>
    hasNavLink && dayNumberText && 'group outline-none'
  }
  dayHeaderContent={({ weekdayText, dayNumberText, hasNavLink }) => (
    <>
      {weekdayText}
      {dayNumberText && (
        <span
          className={
            hasNavLink
              ? joinClassNames(
                  'group-hover:bg-(--hover)',
                  'group-focus-visible:outline-2',
                  'group-focus-visible:outline-(--focus)',
                )
              : undefined
          }
        >
          {dayNumberText}
        </span>
      )}
    </>
  )}
  ```

- **Keep a day number's nav link from spanning the full width of its cell.** By default `dayCellTopInnerClass` is a full-width block element, so clicking or dragging the empty space beside the number navigates instead of selecting the day (and hover/focus fills cover the whole top strip). Make `dayCellTopClass` flex (e.g. `flex justify-end`) or use `w-fit` on `dayCellTopInnerClass` to keep the link tight around the number.

## Keyboard focus

- **Show keyboard focus on everything that can be clicked.** FullCalendar leaves focus styling to you—apply `focus-visible:` classes across its interactive class options (we recommend reusing one consistent ring across FullCalendar and your custom controls):

  ```tsx
  const FOCUS = 'focus-visible:outline-2 focus-visible:outline-(--focus)'
  // the same ring drawn inside, for clipping headers and flush edges (below)
  const FOCUS_INSET = `${FOCUS} focus-visible:-outline-offset-2`

  eventClass={FOCUS}
  // inset so clipping headers and flush scroll/list edges don't cut it off;
  // add both to the classes you already have
  listItemEventClass={FOCUS_INSET}
  navLinkClass={FOCUS_INSET}
  moreLinkClass={FOCUS}
  popoverCloseClass={FOCUS}
  ```

  Keep positive outline offsets out of `FOCUS`. Tailwind's positive utilities can override the
  inset on list items. Apply an outward offset only on a badge that needs contrast against its
  own fill.

  Keep `outline-none` and `outline-hidden` off elements carrying the ring. If a nested badge
  carries it instead, suppress the link outline only while that badge is present.
  See [Nav links](#nav-links).

- **Use `FOCUS_INSET` on any other control inside a clipping parent or flush against a scroll edge.** `navLinkClass` and `listItemEventClass` above already cover day headers (which clip with `overflow: hidden`), day-grid dot events, and edge-to-edge list rows. Use `FOCUS_INSET` anywhere else an outer outline would be clipped:
  - interactive controls inside resource cells or headers (both clip with `overflow: hidden`), such as `resourceExpanderClass`;
  - flush `rowEventClass` or `moreLinkClass` elements sitting against a scroll edge or an `overflow-hidden` `viewClass`;
  - custom toolbar buttons inside an `overflow-hidden` wrapper (or remove the wrapper's overflow).

- **Enable `eventInteractive` while testing** if sample events have no `url` or `eventClick`, since events only take keyboard focus when interactive; leave it off for the app to decide.

## Dragging, resizing, and selecting

- **Style drop targets and date selections with `highlightClass`.** Without a fill there, dragged/resized events appear to float over blank cells.
- **Style resize handles on `*EventBeforeClass` / `*EventAfterClass`** (see "Put resize handles and cut-end indicators on `*EventBeforeClass` / `*EventAfterClass`" above).
- **Leave event cursors to FullCalendar.** FullCalendar sets `pointer`, directional resize arrows, and `not-allowed` with `!important`.
- **Style `isSelected` on events**—it is the only feedback for touch long-press selection.

## Narrow columns

A narrow day grid still allocates a row per event. It has no automatic dots-only or tap-to-list mode.

- **Scale every part of a narrow column down with `isNarrow`.** `isNarrow` flips at `dayNarrowWidth` (`80px` default; `100px` works well)—test in a narrow container rather than just resizing the window:
  - **Events:** tighten padding and font size in both row and column events (`isNarrow` tracks column width, keeping overlapping events consistent; see [Event inner layout](#event-inner-layout) for combining `isNarrow` with `isShort` in time grids).
  - **`+N more` link:** FullCalendar already switches to `numericText` at `<= 60px` (and always in time-grid columns); use `moreLinkContent` to switch earlier at `dayNarrowWidth`, with `whitespace-nowrap` and matching narrow height/margin:

    ```tsx
    moreLinkContent={({ numericText, longText, isNarrow }) =>
      isNarrow
        ? numericText
        : longText
    }
    ```

  - **Day numbers:** tighten font size, any today-badge dimensions (`dayCellTopInnerClass`), and `dayCellTopClass` padding together.
  - **Day headers:** scale font and padding with `isNarrow` (`<= dayNarrowWidth`). FullCalendar keeps your `dayHeaderFormat` at narrow widths and only overrides it to single letters (`"W"`) once a column drops to `<= 60px` (hard-coded), so long formats like `{ weekday: 'long' }` stay full-length until then.

## Verify the theme

Test the app's actual views, including states missing from the design.

- **Geometry.** Check grid lines at section boundaries, [the all-day row](views.md#the-all-day-row),
  [week numbers](views.md#week-numbers), long titles and narrow containers.
- **Controls.** Tab through events, links, toolbar controls and the popover. Check
  [focus visibility](#keyboard-focus) at scroll edges. If nav links are enabled, click a date
  and a week number where available to confirm their destinations.
- **Interactions.** Check selection, dragging and both resize ends when enabled
  (`eventResizableFromStart`). Inspect the [popover](views.md#the-n-more-link-and-popover)
  and drag copy outside the calendar. Compare fonts, colors and scrollbars in each supported mode.
