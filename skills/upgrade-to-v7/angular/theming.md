# Migrate FullCalendar styling in Angular

**Preserve the look.** Do [step 1](#1-capture-and-inventory-v6) before changing packages. When
[the upgrade](SKILL.md#6-finish-the-chosen-look) reaches step 6, resume at
[step 2](#2-choose-the-base-theme). Carry over the properties the app customized and let the theme
supply the rest, unless the user requested an exact match.

**Redesign requested.** Use [New look](#new-look) for both phases.

Consult the references as needed for [selectors](#translate-a-selector),
[Classic sizes](#classic-sizes), [colors](#classic-colors),
[layout and stacking](#skeleton-and-stacking), [shared styles](#portals) and
[Bootstrap 5](#bootstrap-5).

## 1. Capture and inventory v6

**Capture each calendar before upgrading.** Run v6 and screenshot every used view and the states its
styles target. Include today, hover, keyboard focus, selection, dragging, resizing, an open “+more”
popover, narrow columns and dark mode where applicable. Keep the dates, data, viewport and state
reproducible for comparison.

**Check which app styles actually win before replacing v6.** A class can be present while
FullCalendar overrides its styles. Compare computed values on the target and an unaffected neighbor
across relevant views and states. Record which declarations win. Omit and report those that always
lose. If you can't run v6, check the app rules against v6's own CSS. Preserve intent and flag
uncertainty where the source isn't conclusive. Checking v7 alone can't establish what v6 showed.

**Trace styling across the project.** Include shared config, `views` entries, server data,
global stylesheets, Sass, HTML style blocks and inline styles. For each item keep its source,
affected calendars, parts and states. Fill in the v7 target, conflicts and outcome in steps 3–5.
A wrapper such as `#admin-calendar` may distinguish calendars that need separate options.

- **App classes.** Trace `*ClassNames` values through to the rules they activate, including Tailwind
  utilities. Include classes added in `*DidMount` and on events, sources or resources.
- **Selectors.** Search for `.fc` and `fc-`. Expand nested selectors, including `:host` and Sass
  such as `.fc { &-event { … } }`. Check component stylesheets, `::ng-deep`,
  `ViewEncapsulation.None`, inline styles, `<ng-template>` content and DOM mutations.
- **Colors and variables.** Find `--fc-` in styles and code. Pair light and dark values. Include
  calendar defaults, data fields, transforms and setters, especially separate borders and fills.
- **Built-in toolbar.** Look for `fc-toolbar`, `fc-header-toolbar`, `fc-footer-toolbar`,
  `fc-toolbar-chunk`, `fc-button` and `fc-<name>-button`. Separate appearance from changes to
  layout, such as stacking sections on phones. Record both if one rule does both. Wrap, gap or
  centering alone may already match v7. The main procedure handles hand-built toolbars.
- **Theme and project settings.** Find `themeSystem`, `themeClasses`, `StandardTheme` and
  `extends Theme`. Note the styling method and actual dark-mode trigger (class, attribute, system,
  calendar option or none). Use the Tailwind 3 decision and scheduler detection from the upgrade.

Return to [step 2 of the upgrade](SKILL.md#2-read-the-migration-guides).

## 2. Choose the base theme

Use the v6 theme for each calendar to pick a v7 base. Identify its files now. Defer wiring it up
until step 5 unless you need the browser check in step 4.

- **Default or `standard`.** Use Classic. See
  [Stock Themes](https://fullcalendar.io/docs/stock-themes.md), “What a theme is made of” and
  “Angular”.
- **Bootstrap 5.** Use `@fullcalendar/bootstrap5`. Follow “Bootstrap 5 Theme” in the
  [JS guide](https://fullcalendar.io/docs/upgrading-from-v6-js.md) for registration and
  Bootstrap assets. Load Bootstrap, Bootstrap Icons, the Angular skeleton and
  `@fullcalendar/bootstrap5/theme.css` globally as in step 3 of the upgrade. Skip the guide's
  optional restoration of v6's default event colors. Preserve explicit app colors. See
  [Bootstrap 5](#bootstrap-5).
- **Custom `StandardTheme` or `Theme` subclass.** Start with Classic. Follow “Custom Theme Class” in
  the [JS guide](https://fullcalendar.io/docs/upgrading-from-v6-js.md) for the class and icon
  mappings. Remove the subclass and registration. Include every mapped app class in steps 3–5. Use
  `className` for layout on the root alone and [`scopeClass`](#portals) for inherited styles.

## 3. Map styles before writing CSS

Start with the options and data migrated in the main procedure. Work from the original
inventory. Map every destination before running the fork CLI. Combine classes for the same
option in one callback with `joinClassNames` from `@fullcalendar/angular`.

- **Keep app classes.** Include split destinations, data classes and classes added at mount. Keep
  direct `info.el.style` assignments on the equivalent element. They need visual verification but
  don't require the class conflict check.
- **[Translate each selector](#translate-a-selector).** Start with “Options That Replace CSS Hacks”
  in the [CSS guide](https://fullcalendar.io/docs/upgrading-from-v6-css.md). Check
  [skeleton constraints](#skeleton-and-stacking) and [portals](#portals). Drop dead pre-v6 CSS. Set
  aside structural table selectors and “No Replacement” entries for step 5.
- **Map global values by reach.** Check [Classic sizes](#classic-sizes) and
  [Classic colors](#classic-colors) or [Bootstrap 5](#bootstrap-5). A rule targeting just today's
  DayGrid cell stays on that part if a variable would also color other parts.
- **Keep data-driven differences.** Classic and Bootstrap paint the migrated event colors directly.
  For a distinct v6 border, retain the distinction in app data and attach a class to the affected
  events. Check its border against the theme. If `eventContent` used to replace a list-item dot,
  check the `listItemEventBeforeClass` rule from the JS guide for conflicts too.
- **Preserve keyboard focus.** Drop and report blanket `outline: none` on buttons and events.
  Classic uses `:focus-visible`. Check whether `border: none` is redundant on block events with a
  transparent border. On Classic buttons match the border color to the fill for the affected states.
  For grid lines use a transparent border.

### Built-in toolbar

Use the [toolbar class options](https://fullcalendar.io/docs/toolbar-render-hooks.md) for
appearance. For arrangements that match v7, keep the theme's `toolbarLayout: 'wrap'`. Core enforces
that layout even if app CSS says otherwise.

To restore a different arrangement, set
[toolbarLayout](https://fullcalendar.io/docs/toolbarLayout.md) to `'none'`. Supply the whole layout
through `toolbarClass` and `toolbarSectionClass`, including section alignment, gaps, wrapping and
responsive changes. The theme drops its layout gaps in this mode.

## 4. Check for conflicts

**Compare the same property on the same element in overlapping states.** A resting background also
applies on hover and press. Drop a rule only if both value and intent match. For example, Classic
already uses a row for day numbers but aligns them to the end. Preserve a requested start alignment.

**A rule can win the cascade and still conflict.** When both classes set the same property, resolve
it in step 5. Avoid relying on stylesheet order, extra specificity or permanent `!important`.

**Read the installed theme.** The Angular plugin re-exports
`node_modules/fullcalendar/themes/classic/index.js`. Read that file alongside `theme.css` and
`palette.css` in `node_modules/@fullcalendar/angular/themes/classic/`. For Bootstrap inspect
`node_modules/@fullcalendar/bootstrap5/` (`index.js` and `theme.css`) and Bootstrap's CSS.
Follow imports and option branches to the generated classes. Use hashed names for inspection
only.

1. **Collect all classes on the target.** Include global and `views` options, helpers and
   combinations such as `eventClass` with `blockEventClass`, `rowEventClass`, `columnEventClass` or
   `listItemEventClass`. Check `moreLinkClass` with row and column variants and `toolbarClass` with
   header and footer variants. Check the reverse too. A v6 rule may now need multiple parts, such as
   `dayLaneClass` for TimeGrid today or `columnMoreLinkClass` for its overflow link.
2. **Find every occurrence in CSS.** Include descendants, groups, first/last children, RTL, hover,
   focus, active, selected, print, media and feature queries. Consider only branches that can
   coincide. A holiday may also be today, disabled or narrow.
3. **Expand shorthand and utility declarations.** Compare logical and physical sides in each
   direction. A `background` gradient conflicts with `background-color`. Classic's button reset
   touches font, color, background, radius, margin, border and padding. Check the other utilities on
   the button too. For example, replacing a border utility can remove both style and width. Font
   sizes can set line height and rings can set box shadows.
4. **Follow inheritance.** A theme declaration on a child can mask `color`, `font-*` or
   `line-height` that the user intended to inherit from a parent. When the app changes the calendar
   background, check foregrounds in both modes. Classic sets its own text color, so labels that
   inherited a readable color in v6 can disappear. Check time labels, day numbers and popovers
   against their actual backgrounds.

**Probe uncertain cases in the browser** if the calendar might otherwise keep its stock theme.
Temporarily register the stock plugin and load its styles and any palette. Render the rule in the
affected state, then try `!important`. If only the latter works, there's a conflict. If neither
works, recheck the target and [skeleton](#skeleton-and-stacking). Remove the test overrides and keep
only the imports and registration needed for the outcome in step 5.

## 5. Choose one outcome per calendar

Decide which properties to preserve before choosing a fork. A custom button color alone doesn't
require restoring v6 padding or icons. Keep untouched defaults unless an exact match was requested.

Set aside unsupported changes first. A fork can change what the theme draws. It can't change core
layout, scrollers or structure locked by `skeleton.css`. Report each unsupported rule.

**For Classic, use the first matching route.** Keep non-conflicting additions in all three.
[Size variables](#classic-sizes), [scoped values](#portals) and an app-arranged toolbar can work
with the stock theme.

| What remains after using options and variables?         | Route                                                     |
| ------------------------------------------------------- | --------------------------------------------------------- |
| A conflict or a change to the markup the theme supplies | [Full fork](#full-fork)                                   |
| Changes to the shared palette or its dark-mode selector | [Palette-only fork](#palette-only-fork)                   |
| Only new classes or isolated variable overrides         | [Stock theme with additions](#stock-theme-with-additions) |

**Check the reach of a variable before forking.** A change to one part can stay on the stock theme
if the variable can be scoped to exactly the intended elements and states. Verify the other states,
descendants, neighboring elements and each supported color scheme. If you can't isolate the change
reliably, use a full fork.

For example, if only the enabled Today button had a custom resting fill in v6, set
`buttons.today.className` to `'app-today'`. This keeps the stock focus and disabled fills.

```css
.app-today:enabled:not(:focus-visible) {
  --fc-classic-button: #00569b;
}
```

Match the selector to the v6 behavior. Use `.app-today` alone if the color should carry through
focus and disabled states too. Set `--fc-classic-button-border` as well if the border matched the
fill. Check contrast, keyboard focus, hover, press and disabled appearance. Classic uses the strong
button colors for both hover and press. For a fixed declaration like the inline border width, edit
the utility in a full fork and preserve its border style.

**Bootstrap 5 supports additions only.** Use [Bootstrap variables](#bootstrap-5) where possible. The
CLI can't fork Bootstrap 5. Report each unresolved conflict or structural change.

**Keep calendars independent.** Scope differing palettes and sizes to each calendar and its
[portals](#portals). Keep stock imports still needed elsewhere. For different full forks, use
separate output directories or parameterize a shared fork.

### Stock theme with additions

Register the selected plugin and import its styles alongside the skeleton. Classic uses
`@fullcalendar/angular/themes/classic`, its `theme.css` and its `palette.css`. Bootstrap 5 uses
its own setup from step 2. Add the mapped classes through the corresponding options. Put styles
in global CSS or Sass, or use Tailwind 4 utilities. Encapsulated styles apply to markup in the
component's own `<ng-template>`s. They won't reach markup rendered by the calendar itself.

**Protect dark mode.** A light-only color should leave the theme's dark appearance intact. Scope the
new rule to the app's light mode. Check the popover and drag copy as well. Tailwind's dark variant
follows system preference unless the app configures a different trigger. Flag missing dark
equivalents.

### Fork settings

Run the [theme fork CLI](https://fullcalendar.io/docs/forking-themes.md) from the app directory. Use
a fresh `--out` directory and pass choices explicitly with `--json`. Both fork commands take the
same scheme flags.

| Dark-mode trigger                      | Flags                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------ |
| Class                                  | `--color-scheme class --dark-class dark` using the actual name without the dot |
| Attribute equal to `dark`              | `--color-scheme attr --dark-attr data-theme` using the actual attribute        |
| System preference                      | `--color-scheme media`                                                         |
| Calendar `colorScheme` or no dark mode | `--color-scheme prop`, keeping light-only apps light                           |

Read `error.message` on failure. Exit code 2 means files already exist. Choose a fresh path to avoid
overwriting edits. On success follow `instructions.steps` in order. The CLI writes the fork and
leaves integration to you.

### Palette-only fork

```sh
npx @fullcalendar/angular theme-fork classic --palette-only \
  --out src/app/calendar-palette --color-scheme prop --json
```

Apply [Classic colors](#classic-colors) to the generated `palette.css`. Use that copy in place of
the stock palette. Keep the stock plugin and theme stylesheet. Apply
[additions](#stock-theme-with-additions) and [size variables](#classic-sizes) as needed. See
[Color Palettes](https://fullcalendar.io/docs/color-palettes.md), “Forking a Palette”.

### Full fork

```sh
npx @fullcalendar/angular theme-fork classic --out src/app/calendar-theme \
  --styling css --color-scheme prop --ts --no-scheduler --json
```

Full forks use TypeScript and require **Angular 17+** for `@if` and `@for`. Choose `--scheduler`
for resource or timeline views and `--no-scheduler` otherwise. Use `--styling css` for global
CSS or Sass and `--styling tailwind` only for Tailwind 4. CSS modules aren't supported.

If the app lacks the required template syntax, keep stock with non-conflicting additions and a
palette-only fork if needed. Report which changes need a full fork. Don't hand-write a
replacement or upgrade Angular to bypass `UNSUPPORTED_VARIANT`.

- **Replace stock wiring for this calendar.** Keep the global skeleton. Remove the stock plugin
  from `plugins` and remove its global styles unless still needed elsewhere. The generated
  components load their own theme styles. Import the standalone `EventCalendarComponent` from
  `event-calendar.component.ts` or `SchedulerComponent` from `scheduler.component.ts` for
  resource or timeline views. Render `<event-calendar>` or `<scheduler>` with the existing
  inputs. Only `<scheduler>` takes `[resources]`. Update component refs and keep
  `FullCalendarModule` where still used.
- **Keep app templates in their original context.** Neither wrapper forwards child templates.
  Query each app template outside conditional blocks with `@ViewChild` and `{ static: true }`.
  Return its `TemplateRef` from the matching content callback in `options`, such as
  `eventContent: () => this.eventTpl`. If moving a template into the fork, put it inside
  `<full-calendar>` in `event-calendar.component.html`, including resource templates. Supply any
  bindings, directives and pipes there. A template under `<event-calendar>` won't reach the
  calendar.
- **Check overlapping options.** The fork adds the app's `className` and `scopeClass` to its
  own. Other class and content options replace the fork's defaults. A `buttons.prev` entry
  replaces the whole button, including its icon. Within each `views` entry, matching options
  replace the fork's. Check options migrated in
  [the upgrade](SKILL.md#4-migrate-options-data-apis-and-types), including spreads. Keep dynamic
  inputs at the call site. To combine `eventClass` values, follow the generated `className`
  pattern in `ngDoCheck`. Destructure the app value alongside the merged options and rebuild the
  joined callback only when that value changes. Edit resource and timeline options in
  `SchedulerComponent`.
- **Put the mapped styling in the fork.** Replace conflicting declarations or classes, add
  non-conflicting ones and change theme-owned structure there. Move app conditions into the matching
  option where needed. Edit its own `palette.css` for palette changes. Remove superseded rules and
  registrations.
- **Check shared classes and helpers before editing.** A CSS fork's `.fc-classic-border` can style
  many parts. For a single target replace that utility on the target option. Branch or split
  `getDayClass` (cells and lanes), `getSlotClass` (lanes and headers) and `dayRowCommonClasses`
  (DayGrid, MultiMonth and TimeGrid) where their uses differ.
- **Set interactive states deliberately.** Classic doesn't derive hover, focus, active or selected
  shades from a new base color. Inspect `--fc-classic-button-strong`, `--fc-classic-faint`,
  `--fc-classic-muted` and `--fc-classic-strong`. Block events have no hover background by default.
  Preserve keyboard focus and apply the same light/dark checks as for additions.

Continue with [verification](SKILL.md#7-verify-the-whole-upgrade).

## New look

**Before the package change**, skip screenshots. Find old theme registrations, CSS, variables,
classes, custom content and DOM mutations. Record meaningful states from data, callbacks and
selectors. For example, a class added by `dayCellDidMount` may be the only indication of unavailable
dates. Return to [the migration guides](SKILL.md#2-read-the-migration-guides).

**After migrating options and data**, remove obsolete registrations, subclasses and decoration for
this calendar. Preserve behavior, meaningful distinctions and styles other calendars still need.

- **Named stock theme.** Install its plugin and styles following
  [Stock Themes](https://fullcalendar.io/docs/stock-themes.md), “Angular”. Carry over the
  recorded states.
- **Custom design.** Use the [theming skill](../theming/SKILL.md) with the requested design and the
  recorded states.

## 6. Report

Include the result in [the upgrade report](SKILL.md#8-report-the-result). Group calendars with the
same outcome.

- **Summarize what changed.** Name the theme, why a fork was needed, what carried over and what was
  removed. Include plain CSS fallbacks, any app-owned toolbar layout and the loss of automatic stock
  theme fixes after a full fork.
- **Detail exceptions.** Include unsupported rules, removed focus suppression, missing dark colors
  and wider effects of Bootstrap overrides. For preserved looks compare against the baseline and
  check “Classic Theme” or “Bootstrap” in the
  [changelog](https://fullcalendar.io/docs/upgrading-from-v6.md). Check text size, month row
  positions, auto height, colors and interactive states. Report only relevant differences and
  comparisons you couldn't make.

## Translate a selector

Look up the last part a selector styles under the relevant view in the
[CSS migration guide](https://fullcalendar.io/docs/upgrading-from-v6-css.md). For a selector
combining several states, combine their tests in one callback. Keep pseudo-classes, pseudo-elements
and media queries in CSS on the new class.

For example, `.fc-day-today .fc-daygrid-day-number` targets the number inside today's cell.

```ts
import type { CalendarOptions } from '@fullcalendar/angular'

const options: CalendarOptions = {
  dayCellTopInnerClass: (info) => info.isToday && 'my-today-number',
}
```

- **Check the part's arguments** in the
  [render hook index](https://fullcalendar.io/docs/render-hook-index.md). Use `info.dow` for
  weekdays in the calendar's time zone. For event segments, check `isStart`, `isEnd`,
  `isStartResizable` and `isEndResizable` independently.
- **Retain view scope.** Use `views.dayGridMonth` for `.fc-dayGridMonth-view` and `views.dayGrid`
  for `.fc-daygrid`. View classes add to top-level classes. `multiMonth` doesn't inherit `dayGrid`,
  so target both if needed. v6 `.fc-daygrid-event` also reached the TimeGrid all-day row
  (`views.timeGrid.rowEventClass`).
- **Test state where it's available.** Day and list-day inner parts receive date state. Event inner,
  before and after parts receive event display state. Event time and title classes, including
  `backgroundEventTitleClass`, get only `event`, `timeText`, `isNarrow` and `isShort`. For
  selection, put a conditional class on `eventClass` and use `.my-event-selected .my-event-title`.
  Anchor CSS on custom content the same way.
- **Recover the original scope.** For `.fc a` or `.fc button`, check which parts actually matched in
  v6. Target each through its option. Move wrapper IDs that distinguish calendars into separate
  configurations. Drop specificity-only wrappers and `!important`. Table selectors and positional
  selectors meaning “first column” need a new target based on intent.
- **Check alignment and sizing.** TimeGrid slot label alignment belongs to the theme.
  `slotMinHeight` has a floor set by the tallest label plus 1px. Shrink the label too when necessary
  and check `expandRows`.

## Classic sizes

Use [Classic Theme Sizes](https://fullcalendar.io/docs/classic-theme-sizes.md) to find a
variable. Check all its uses in `theme.css` and trace the classes back to the plugin. For global
changes use `:root` in unlayered app CSS. For one calendar use [`scopeClass`](#portals). It
covers every view. Keep size overrides outside `@theme` and `@layer`.

- **Recover v6 root scaling.** Classic sizes parts in pixels. To reproduce a change from 16px to
  13px, scale the applicable defaults by 13/16. Check `--fc-classic-toolbar-title-font-size` and the
  equivalent `button`, `day-header`, `day-number`, `event`, `slot-header` and `more-link` font
  sizes.
- **Check exceptions.** `--fc-classic-event-padding` covers DayGrid row events only.
  `--fc-classic-block-event-title-font-weight` covers row and column events. TimeGrid event time and
  narrow-cell day-number padding lack dedicated variables. In a Tailwind fork edit utilities
  directly because it omits size variables.

## Classic colors

Use the [CSS migration guide](https://fullcalendar.io/docs/upgrading-from-v6-css.md) for variable
mappings. Check where each value is used before choosing a route. Unlike size defaults, Classic's
palette uses `:root`. A competing `:root` block can lose on load order. Fork the palette for shared
changes.

- **Event fill and border.** If they differed in v6, keep the separate border on `blockEventClass`.
  The event palette value alone can't express both.
- **Shared colors.** Classic's button hover, press and selected states share the strong button
  colors. List hover, disabled cells and non-business hours share `--fc-classic-faint`. A more-link
  fill can also affect pressed backgrounds. Check the states the app left alone.
- **Palette forks.** Edit the generated palette directly. Keep dark overrides in its dark block. A
  light change can affect dark mode through inheritance. Restore the original dark result where
  needed. If an app token already switches with the mode, reference it in both blocks.

## Skeleton and stacking

See “Skeleton Rules” and “z-index” in
[Custom Themes](https://fullcalendar.io/docs/custom-themes.md). A theme fork still uses
`skeleton.css`.

- **Move padding inward.** Keep fills and borders on the outer cell. Find the part that owns each
  line before styling it. Use transparent borders to hide lines without shifting the grid.
- **Replace obsolete stacking rules.** Report internal z-index overrides that core prevents.
  Position and stack the calendar with `className`. For a popover above app chrome use a z-index
  class on `popoverClass`, or `--bs-popover-zindex` on that class for Bootstrap 5.

## Portals

**Share inherited styles with [scopeClass](https://fullcalendar.io/docs/scopeClass.md).** The root,
“+more” popover and floating drag copy each get that class. Use it for per-calendar variables and
inherited defaults. Put it on app-owned menus separately.

- **Check the floating event.** The shared class lands on the event itself. It can override event
  colors or line heights there. Keep layout on the root via `className` and event-specific text
  styles on the inner part, such as `blockEventInnerClass`.
- **Check the dark selector.** A variable declared on the class overrides values inherited from
  an ancestor. Follow “Overriding a Color for One Calendar” in
  [Color Palettes](https://fullcalendar.io/docs/color-palettes.md) for the calendar option,
  page-level dark mode and print.
- **Replace ancestor selectors.** Move `#calendar .fc-popover` rules to `popoverClass`,
  `popoverCloseClass` or the relevant day options with `info.inPopover`. Check DayGrid and all-day
  drags, plus TimeGrid and timeline drags off a valid target.

## Bootstrap 5

- **Keep site-wide Bootstrap styling.** Sass variables, Bootswatch, `--bs-*` and global
  `.btn-primary` rules carry over. Move rules scoped through `.fc` or `.fc-theme-bootstrap5` onto
  app classes via `buttonClass` or the relevant option. Drop and report redundant fixes such as
  manually setting events to `var(--bs-primary)`.
- **Check Bootstrap's own classes.** Inspect `btn`, `btn-primary`, `active` and popover classes,
  including their interactive states. Utilities such as `bg-warning`, `bg-info`, `bg-body-*`,
  `text-body-*` and `border-primary` can carry `!important`.
- **Translate color variables.** Prefer `eventColor`, `eventContrastColor` or
  `backgroundEventColor`. Otherwise set matching inherited `--bs-*` values on
  [scopeClass](#portals). Include RGB companions where needed, such as `--bs-warning-rgb` for
  `bg-warning`. Check other Bootstrap components inside the calendar and report wider effects.
