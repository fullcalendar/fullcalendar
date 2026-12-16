# Migrate FullCalendar styling in Web Component

**Preserve the look.** Do [step 1](#1-capture-and-inventory-v6) before changing packages. When
[the upgrade](SKILL.md#6-finish-the-chosen-look) reaches step 6, resume at
[step 2](#2-choose-the-base-theme). Carry over the properties the app customized and let the theme
supply the rest, unless the user requested an exact match.

**Redesign requested.** Use [New look](#new-look) for both phases.

**Styling boundary.** Page CSS can style the host and supply inherited fonts, sizes and palette
variables. It can't select parts inside the shadow root. The CLI supports palette-only forks.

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

**Trace styling across the project.** Include the `options` attribute and property, shared
config, `views` entries, server data, global stylesheets, Sass, CSS modules, CSS-in-JS, HTML
style blocks and inline styles. For each item keep its source, affected calendars, parts and
states. Fill in the v7 target, conflicts and outcome in steps 3–5. A wrapper such as
`#admin-calendar` may distinguish calendars that need separate options.

- **App classes.** Trace `*ClassNames` values through to the rules they activate, including Tailwind
  utilities. Include classes added in `*DidMount` and on events, sources or resources.
- **Selectors.** Search for `.fc` and `fc-`. Expand nested selectors, including `:global()` and
  Sass such as `.fc { &-event { … } }`. Check DOM mutations and `*Content` callbacks returning
  HTML or DOM nodes, including `{ html }` and `{ domNodes }`.
- **Colors and variables.** Find `--fc-` in styles and code. Pair light and dark values. Include
  calendar defaults, data fields, transforms and setters, especially separate borders and fills.
- **Built-in toolbar.** Look for `fc-toolbar`, `fc-header-toolbar`, `fc-footer-toolbar`,
  `fc-toolbar-chunk`, `fc-button` and `fc-<name>-button`. Separate appearance from changes to
  layout, such as stacking sections on phones. Record both if one rule does both. Wrap, gap or
  centering alone may already match v7. The main procedure handles hand-built toolbars.
- **Theme and project settings.** Find `themeSystem`, `themeClasses`, `StandardTheme` and
  `extends Theme`. Note the styling method and actual dark-mode trigger (class, attribute,
  system, calendar option or none). Check whether page styles depended on light DOM. Separate
  host layout from rules targeting calendar internals.

Return to [step 2 of the upgrade](SKILL.md#2-read-the-migration-guides).

## 2. Choose the base theme

For the default theme, `standard` or a custom `Theme` subclass, start with Classic. Map the
subclass's behavior using “Custom Theme Class” in the
[JS guide](https://fullcalendar.io/docs/upgrading-from-v6-js.md). Remove the obsolete subclass
and registration. App stylesheets, including Bootstrap 5 and utility classes, cannot style
internal parts. For `themeSystem: 'bootstrap5'`, use the replacement agreed on in step 1 of
the upgrade. Keep Bootstrap elsewhere in the app.

Use the [Web Component setup](SKILL.md#3-update-packages-imports-and-stylesheets) for the chosen
theme. Keep the skeleton and theme style modules even if you replace the palette.

## 3. Preserve behavior and data

- **Use options for layout.** Check “Options That Replace CSS Hacks” in the
  [CSS guide](https://fullcalendar.io/docs/upgrading-from-v6-css.md). Use `borderless` or its
  edge settings, `dayHeaderAlign`, `resourceDayHeaderAlign`, `slotHeaderAlign`, `slotMinHeight`,
  `buttonDisplay` and sticky header or title options where they match the original intent. Keep
  the stock toolbar layout unless the app supplies its own toolbar.
- **Preserve event colors.** Use `color` and `contrastColor` on events and sources. Use
  `eventColor`, `eventContrastColor` and `backgroundEventColor` as applicable. A distinct border
  may have no equivalent. Keep behavior and meaningful content even when its CSS can't carry
  over.

## 4. Check palette coverage

Use the [CSS guide](https://fullcalendar.io/docs/upgrading-from-v6-css.md) to map colors.
Inspect `@fullcalendar/web-component/themes/classic/palette.css` from the installed package or
the exact CDN release. Check where the same variable colors several states. Classic shares
strong button colors across hover, press and selected states. A change for one button may affect
every button.

For different calendars check inherited values on each host. Verify actual colors inside the
shadow root, including dark mode, focus, popovers and dragged events. A dark-mode selector in
page CSS must match the host or an ancestor.

## 5. Apply supported changes

Move inherited styles such as `font-family` to the host. For Classic, map v6 typography, padding
and radii to [Classic Theme Sizes](https://fullcalendar.io/docs/classic-theme-sizes.md). Set the
variables on `:root` for all calendars or on the host for one calendar.

```css
full-calendar.compact {
  --fc-classic-event-font-size: 11px;
  --fc-classic-button-padding: 4px 8px;
}
```

For colors on one calendar, put a class directly on `<full-calendar>`. Follow “Overriding a Color
for One Calendar” in [Color Palettes](https://fullcalendar.io/docs/color-palettes.md#overriding-a-color-for-one-calendar),
adapting the dark-mode selectors to the app's trigger.

For stock dark mode, set `data-color-scheme="dark"` on `<full-calendar>` or an ancestor.
Remove the attribute to inherit the page's scheme. A light value can't override a dark
ancestor. The `colorScheme` option only affects elements inside the shadow root, where
page CSS can't see it.

Keep the stock palette if it already works. To customize shared colors or the dark-mode
selector, use [Forking Themes](https://fullcalendar.io/docs/forking-themes.md) with a fresh
output directory.

```sh
npx @fullcalendar/web-component theme-fork classic --palette-only \
  --out src/calendar-palette --color-scheme attr --json
```

For script tags, write to a directory the site serves. Without a local install, pin the command
using `npx @fullcalendar/web-component@<version>` with the actual version. Choose a dark-mode
trigger that works on the page.

| Dark-mode trigger               | Flags                                                                           |
| ------------------------------- | ------------------------------------------------------------------------------- |
| Stock attribute or no dark mode | `--color-scheme attr` (default). Leave the attribute unset for light-only apps. |
| Other attribute equal to `dark` | `--color-scheme attr --dark-attr data-theme` using the actual attribute         |
| Class                           | `--color-scheme class --dark-class dark` using the actual name without the dot  |
| System preference               | `--color-scheme media` for all calendars                                        |

Apply the class or attribute to the host or an ancestor. Web Component forks reject
`--color-scheme prop`.

On failure read `error.message`. Exit 2 means the output exists. Edit the generated palette and
load it in place of the stock palette via a CSS import or `<link>`. Check inherited light values
in dark mode and preserve the print behavior. See
[Color Palettes](https://fullcalendar.io/docs/color-palettes.md).

Leave out rules that depend on page selectors reaching inside the element. Don't generate a full
fork or inject CSS via private APIs. Record each unsupported change for the report.

## New look

**Before the package change**, skip screenshots. Find old theme registrations, CSS, variables,
classes, custom content and DOM mutations. Record meaningful states from data, callbacks and
selectors. For example, a class added by `dayCellDidMount` may be the only indication of unavailable
dates. Return to [the migration guides](SKILL.md#2-read-the-migration-guides).

**After migrating options and data**, remove obsolete registrations, subclasses and decoration for
this calendar. Preserve behavior, meaningful distinctions and styles other calendars still need.

- **Named stock theme.** Install its plugin and styles following
  [Stock Themes](https://fullcalendar.io/docs/stock-themes.md), “Web Component”. Keep the
  [load order from step 3](SKILL.md#3-update-packages-imports-and-stylesheets) and carry over
  the recorded states.
- **Custom design.** Keep a stock theme and both style modules. Use the
  [theming skill](../theming/SKILL.md) only for applicable options, content and inline styles.
  Skip its from-scratch setup, full forks and class-based styling. Apply host styles and
  variables as in step 5. Report parts that need internal CSS.

## 6. Report

Include the result in [the upgrade report](SKILL.md#8-report-the-result). Group calendars with the
same outcome.

Name the chosen theme and any inherited styles, size or palette changes. Compare the migrated
views with the baseline. Identify each lost customization, including any layout, typography,
separate borders or Bootstrap styles that depended on light DOM. Report omitted focus
suppression, unintended changes to shared colors and states you couldn't verify. Explain the
shadow DOM constraint once.
