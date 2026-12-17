---
name: upgrade-to-v7
description:
  Upgrade a Web Component project from FullCalendar v6 to v7, including packages, options, event
  data, custom CSS and themes. Use for v6 migrations even if the v7 Web Component package is
  already installed.
---

# Upgrade FullCalendar for Web Component to v7

Keep the app's behavior and custom styling. Use v7 defaults for everything the app left to
FullCalendar. Recreate old defaults only for an explicit request to match them. A requested redesign
takes precedence.

Work from a written inventory. Type checking alone misses implicit defaults, runtime settings
and data from outside the element.

## 1. Check the v6 app before editing

**Recover the starting point.** If v7 was installed to get this skill, use the diff, lockfile or
last pre-upgrade commit to identify v6 dependencies and options. Preserve work already done.

**Target FullCalendar v7.2.0 or later within v7.** Choose an exact `@fullcalendar/web-component`
release. For script tags, pin the same release in every asset URL and follow the script
instructions in step 3. For modules, read `peerDependencies` and `peerDependenciesMeta` from its
installed `package.json` only if the version matches. Otherwise query the registry for that
exact release.

```sh
npm view "<package>@<version>" peerDependencies peerDependenciesMeta --json
```

**Resolve blockers before editing files or installing packages.** If a decision is needed, ask and
wait. In a noninteractive session, end with the question and leave the project unchanged.

- **ESM support for module builds.** Check each runtime and test runner independently. v7 npm
  imports use ESM. A working app build or Node's `require(esm)` support says little about
  CommonJS tests in Jest. If a loader lacks ESM support or a suitable transform for
  FullCalendar, explain the change needed and ask how to proceed. Leave tests, scripts and
  runner configuration unchanged.
- **Bootstrap 4** (`themeSystem: 'bootstrap'`). v7 dropped this theme. Ask which look to use if the
  user hasn't chosen one.

**Identify scheduler apps.** Follow the scheduler instructions if the app uses
`schedulerLicenseKey`, a `fullcalendar-scheduler` bundle or any v6 `@fullcalendar/` premium
package (`resource`, `resource-daygrid`, `resource-timegrid`, `resource-timeline`, `timeline`,
`scrollgrid` or `adaptive`). Leave the license key untouched. Record only whether it uses the
old open-source key. Keep key values out of notes and reports.

**Inventory the whole project.** Record locations and affected calendars, including shared code.

- **Calendars and options.** Find `<full-calendar>`, custom tag registrations and elements
  created in JS. v6 used light DOM unless the element had the `shadow` attribute. Search HTML
  and server templates for JSON in the `options` attribute. Follow assignments to the `options`
  property, including later updates. Record module builds, script tags and any reliance on light
  DOM, the old `shadow` setting or direct DOM queries. Trace shared settings, spreads, `views`,
  `customButtons`, `buttonText` and runtime calls to `setOption`, `getOption`, `resetOptions`,
  `on` and `off`.
- **Data.** Trace events, event sources and resources back to their producers, including feeds,
  `eventDataTransform` and `setProp`. Check classes and colors on each.
- **Packages and features.** List dependencies, plugins, views, locales, named time zones, format
  strings, recurrence, iCalendar and Google Calendar feeds, custom views and custom plugins.
- **Toolbars.** Record the effective `headerToolbar` on each calendar after spreads. Distinguish
  configured, omitted (v6 supplied a default), disabled and hidden by CSS. Find any app controls
  calling `prev()`, `next()`, `today()` or `changeView()`.
- **Styling.** Find `.fc`, `.fc-*` and `--fc-*` rules, `*ClassNames`, styled `*Content` markup,
  `*DidMount` styling, classes in data, distinct event border and background colors, `themeSystem`
  and `Theme` subclasses. Include `eventContent` that replaced a DayGrid list-item dot. Colors that
  map directly to v7 fields alone need only step 4.
- **DOM dependencies.** Search for `fc-` outside stylesheets too. Check HTML, JS strings,
  `querySelector`, `closest`, jQuery and test selectors. v7 removes the v6 part classes. Ignore
  obsolete v1–v4 selectors in code and tests (`.fc-unthemed`, `.fc-state-*`, `.fc-widget-*`,
  `.fc-day-grid`, `.fc-left`). Remove dead CSS when porting those stylesheets.

### Choose a route for each calendar

v7 always uses a shadow root. Check the [supported styling options](theming.md)
against the app's Bootstrap 5 theme or custom CSS. If the requested look would lose important
styling and the user hasn't chosen a replacement, explain what would change. Ask whether to
accept those differences or switch to Vanilla JS (`fullcalendar`), where page CSS can target
calendar parts. Wait before editing.

If they choose Vanilla JS, use `skills/fullcalendar-vanilla-upgrade-to-v7/SKILL.md` and its
sibling `theming.md` from the chosen `fullcalendar` release. If needed, run
`npm pack fullcalendar@<version>` in a temporary directory and unpack the tarball there.
Follow those guides and replace the custom element with a `Calendar` instance.

| Route                                                          | Before changing packages                                              | After installation                      |
| -------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------------- |
| New look requested                                             | [Record meaningful states](theming.md#new-look) without screenshots   | Finish that section in step 6           |
| Preserve custom styling, a non-default theme or an exact match | [Capture and inventory v6](theming.md#1-capture-and-inventory-v6) now | Resume at step 2 of that file in step 6 |
| Unmodified v6 default with no request for an exact match       | Skip screenshots                                                      | Install stock Classic in step 3         |

For a required baseline when v7 is already installed, use a temporary worktree at the last
pre-upgrade commit and remove it afterwards. If v6 can't run, work from source and note the missing
comparison. Preserve loading, sign-in and error states. Keep mocks out of shipped code and report
any checks that used simulated data.

## 2. Read the migration guides

Read the raw Markdown (for example, with `curl -fsSL`). If a page is unavailable, check the
installed source and types and flag anything still unverified. List the removed and renamed v6 names
to search for in step 7.

- **[JS migration guide](https://fullcalendar.io/docs/upgrading-from-v6-js.md).** Read “Web
  Component”, “Toolbar”, “Events (General)”, “Calendar Views (General)” and “Misc”. Follow the
  inventory through the relevant views, plugins, locales, interactions and customizations.
  Scheduler apps also need “Resources (General)” and the relevant resource views. Translate JSX
  props to element options and use the shadow DOM setup in step 3.
- **[Changelog](https://fullcalendar.io/docs/upgrading-from-v6.md).** Read it in full. Note
  applicable API and behavior changes and visual defaults for the report. Check removals such as
  `updateSize()` and `windowResize` and renames such as `stickyHeaderDates` to `tableHeaderSticky`.
- **CSS migration guide.** Use it through [theming.md](theming.md) for calendars with styles to
  port.

## 3. Update packages, imports and stylesheets

### Module builds

Use the project's package manager and update its lockfile. For global scripts, skip to
[Script tags](#script-tags).

- **Install `@fullcalendar/web-component` at the chosen release.** Move the standard plugins and
  locales under this package. See “Web Component Standard Packages” and “Locales” in the JS
  guide. Keep the tag name. For a custom tag use the
  [custom element registration](https://fullcalendar.io/docs/web-component.md#customizing-the-tag-name)
  instead of importing `/global`.
- **Scheduler apps only.** Install the matching `@fullcalendar/web-component-scheduler`
  alongside the base package. Remove `resourcePlugin` from imports and the `plugins` array.
  Import premium plugins from subpaths such as `resource-timeline` and named types such as
  `ResourceApi`, `ResourceInput`, `Resource*Info`, `ColSpec` and `GroupSpec` from the
  scheduler root. Shared types such as `MountInfo` come from `@fullcalendar/web-component`.
- **Match separate plugins to the calendar release.** Upgrade `@fullcalendar/rrule`,
  `@fullcalendar/icalendar` and `@fullcalendar/google-calendar` where used.
- **Check date formatting.** Named time zones work without a plugin. Install the matching
  `@fullcalendar/format-luxon3` or `@fullcalendar/format-moment` only if the app uses its format
  strings. Follow the JS guide for conversion helpers.
- **Satisfy each package's peers.** Repeat the step 1 lookup for the scheduler and each separate
  plugin in use. Keep compatible versions. Install or update required peers such as
  `temporal-polyfill` and, as applicable, `rrule`, `ical.js`, `luxon` and `moment`. Check
  optional peers only when present or needed. Report conflicts you can't resolve without
  bypassing peer checks.
- **Remove superseded v6 packages.** Keep a compatible direct `@fullcalendar/core` dependency
  only if still required.
- **Load styles before registering the element.** Registering the element immediately runs the
  constructor for any `<full-calendar>` tags already on the page. The skeleton and theme are
  JavaScript modules that install styles in each shadow root.
  Only the palette is a CSS import. For the default route use Classic. For other routes choose
  the theme in [step 2](theming.md#2-choose-the-base-theme) before loading its assets.

  ```js
  import '@fullcalendar/web-component/skeleton.styles'
  import '@fullcalendar/web-component/themes/classic/theme.styles'
  import '@fullcalendar/web-component/themes/classic/palette.css'
  import classic from '@fullcalendar/web-component/themes/classic'
  import dayGrid from '@fullcalendar/web-component/daygrid'
  import '@fullcalendar/web-component/global'

  const el = document.querySelector('full-calendar')
  el.options = {
    plugins: [classic, dayGrid],
    initialView: 'dayGridMonth',
  }
  ```

  Adapt the example to the existing options and plugins. When initializing through JS, remove
  any competing `options` attribute. If the element reconnects, it creates a new calendar from
  the last supplied options. Refresh cached `getApi()` references and check any state the app
  needs to preserve.

### Script tags

Follow “Web Component” → “Global Script Tags” in the JS guide. Load the scripts in order in the
head without `defer` or `async` so they run before the browser reaches the calendar tags.
Use the chosen package version throughout.

1. Replace the old `index.global.js` scripts with `@fullcalendar/web-component/all/global.js`.
   Scheduler apps then load `@fullcalendar/web-component-scheduler/all/global.js` too.
2. Load `themes/classic/global.js`, `skeleton.styles.js` and `themes/classic/theme.styles.js`
   from the base package as scripts. Link `themes/classic/palette.css` via `<link>`. For other
   stock themes use their corresponding scripts and `themes/<theme>/palettes/<name>.css`.
3. Load locale scripts such as `locales/es/global.js` and any extra plugin globals. The global
   bundles register their plugins automatically.

## 4. Migrate options, data, APIs and types

Apply the guides to each inventory entry. In typed projects, move core type imports to
`@fullcalendar/web-component`. For preserved looks, migrate styling options and callbacks now
and keep the original inventory for step 6. For redesigns, carry over behavior and meaningful
states and skip obsolete decoration. Merge changes into existing callbacks.

- **Remove `shadow`.** v7 always uses shadow DOM. Keep plain data as valid JSON in the `options`
  attribute or use the JS `options` property. Use the property for callbacks and plugin objects.
  Assign a complete options object when updating it. See
  [Web Component](https://fullcalendar.io/docs/web-component.md).
- **Update both writers and readers.** Convert class arrays to space-separated strings. On events
  and sources use `className`, `color` and `contrastColor`. On calendar options and resource event
  defaults use `eventClass`, `eventColor` and `eventContrastColor`. If background events inherited
  the calendar's v6 `eventBackgroundColor` or `eventColor`, set `backgroundEventColor` to that fill
  too. In v7, the calendar's `eventColor` alone no longer supplies it. Preserve any distinct border
  color for step 6. Include API reads and string keys passed to setters.
- **Keep hand-built toolbar calls on `el.getApi()`** once the element has a calendar. Remove CSS
  that hid the built-in toolbar and set `headerToolbar: false` in the options. Compare the
  displayed title in each view. A custom heading reading `view.title` also inherits changed
  defaults. If a week loses its date range, set that view's `titleFormat` with `month`, `day`
  and `year`.
- **Set navigation targets.** With `navLinks`, set `navLinkDayClick` and, for week numbers,
  `navLinkWeekClick` to open the intended views.
- **Replace v6 DOM dependencies in app code and tests.** Follow “DOM Queries & Tests” in the
  [JS guide](https://fullcalendar.io/docs/upgrading-from-v6-js.md). Prefer the API, then a mount
  callback. Page-level selectors cannot reach internal elements. For tests, query the open
  `el.shadowRoot` after initialization and use app-owned markers. Find each part in the
  [render hook index](https://fullcalendar.io/docs/render-hook-index.md). Pair listeners added
  in `*DidMount` with cleanup in `*WillUnmount`. Leave unresolved code intact and report it.

## 5. Check for silent regressions

**Check each split option across all affected views.** Keep the original where it still applies and
add every other destination the calendar uses. Check class, content, mount and unmount options
separately. Adapt each callback to the new part's arguments.

| v6 customization                | v7 destinations                                                                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `dayHeader*`                    | `dayHeader*` and, for lists, `listDayHeader*`. Check the list content arguments.                                                                                                           |
| `dayCell*`                      | Keep cell options for DayGrid and the all-day row. Use `dayCellTopContent` for the day number. Also set `dayLane*` for TimeGrid classes and mount/unmount. Lanes have no content option.   |
| Event rendering                 | `event*` and, for background events, `backgroundEvent*`                                                                                                                                    |
| `nowIndicator*` rendering       | `nowIndicatorHeader*` for the arrow and `nowIndicatorLine*` for the line                                                                                                                   |
| `weekNumber*` rendering         | `inlineWeekNumber*` in DayGrid and `weekNumberHeader*` in TimeGrid                                                                                                                         |
| `allDay*` rendering             | `allDayHeader*` in TimeGrid and list `event*` options for all-day text                                                                                                                     |
| Scheduler `resourceLabel*`      | `resourceDayHeader*` in resource grids and `resourceCell*` for timeline title cells (`info.field === 'title'`)                                                                             |
| Scheduler `resourceGroupLabel*` | `resourceGroupHeader*` for row groups and `resourceCell*` with `!info.resource` for column groups. Use `info.fieldValue` instead of `info.groupValue` in both and in `resourceGroupLane*`. |

- **Restore the default toolbar where v6 supplied it.** v7 defaults to none. Set
  `headerToolbar: { start: 'title', end: 'today prev,next' }` if v6 showed the default. If CSS
  hid it, remove the hiding rule and disable the toolbar explicitly.
- **Merge button settings into `buttons`.** Move `customButtons` and `buttonText` together. Use
  `buttons.dayGridMonth.text` for that view. A key like `month` silently does nothing. Page icon
  classes cannot reach the shadow root. For custom `buttonIcons`, use
  `buttons.<name>.iconContent` with self-contained markup or inline SVG.
- **Inspect each `views` entry by hand.** Check nested `buttonText` and `classNames` even if the
  config type-checks. Before adding a view override to restore a changed default, check what the
  view inherited in v6. A calendar-wide `dayHeaderFormat` can apply to both month and week. Keep
  that format when switching views.
- **Check DayGrid list-item events.** If v6 `eventContent` hid the dot, follow “DayGrid View” →
  “Events” in the JS guide for both DayGrid and MultiMonth.

## 6. Finish the chosen look

Skip default calendars. For preserved looks, follow [steps 2–5](theming.md#2-choose-the-base-theme).
For redesigns, finish [New look](theming.md#new-look).

## 7. Verify the whole upgrade

- **Run the project's build, tests and type check** where available.
- **Search the whole project, including data files,** for the names from step 2. Include these
  case-insensitive substrings even in typed projects. Review matches in context.

  ```sh
  rg -i 'classNames|backgroundColor|borderColor|textColor'
  rg -i 'buttonText|buttonIcons|themeSystem|groupValue|@fullcalendar/core'
  rg -i 'updateSize|windowResize|stickyHeaderDates|createPlugin'
  rg -i 'toLuxon|toMoment|\.global(\.min)?\.js'
  ```

- **Verify toolbars from the inventory.** Searching for `headerToolbar` misses calendars that relied
  on the v6 default. Check those for a title, Today and both navigation buttons. Keep intentionally
  suppressed toolbars off.
- **Reconcile `fc-` matches** in source, tests and styles. Check for obsolete v6 variables, old
  selectors, duplicate registrations and leftover `shadow` attributes. Check for both skeleton
  and theme styles in `el.shadowRoot.adoptedStyleSheets` or fallback `<style>` tags. Verify
  palette values in both modes.
- **Run the app and open every configured view.** Check the console for “Unknown option” warnings.
  View-specific warnings can wait until that view opens. Unknown event data fields give no warning.
  Exercise navigation and affected interactions. Compare each captured v6 view and state, including
  popovers and dragging.
- **Check off the inventory.** Give every item, including every styling entry, an outcome or an
  explicit limitation.

## 8. Report the result

Summarize successful work and verification briefly. Group routine selector replacements. List each
omission, compromise, remaining visible difference and unverified behavior once. Say if the app
couldn't run or visual comparison was unavailable.

- **Scheduler apps only.** Leave the licensing decision to the user. Refer to the old preset as “the
  v6 open-source preset”. Omit all key values from the report, including public presets. If the app
  uses that preset, explain that v7 no longer accepts it and link to
  [Premium License](https://fullcalendar.io/docs/upgrading-from-v6#premium-license) for AGPLv3 and
  commercial options. Otherwise ask the user to confirm coverage for v7.
- **Group remaining changes by view, API behavior and theme.** Include applicable formatting and
  visual defaults from the changelog. For stock Classic, check “Classic Theme” for text size and
  month row sizing at fixed and automatic heights. For customized calendars include the
  [theming findings](theming.md#6-report).
