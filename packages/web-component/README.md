
# FullCalendar Web Component

FullCalendar [Web Component](https://developer.mozilla.org/en-US/docs/Web/Web_Components/Using_custom_elements) package for rendering a calendar

## Installation

```sh
npm install @fullcalendar/web-component temporal-polyfill
```

## Coming from v6?

In v7, plugins like dayGrid and timeGrid are part of this package, imported from subpaths like `@fullcalendar/web-component/daygrid`. The separate `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/interaction` (etc.) packages are FullCalendar v6. Don't install them with v7, and don't downgrade to v6: uninstall them and import plugins from `@fullcalendar/web-component/daygrid`. See the [upgrade guide](https://fullcalendar.io/docs/upgrading-from-v6).

## Agent skills

Point your coding agent to the installed guide for your task.

- Upgrade from v6 to v7 — `node_modules/@fullcalendar/web-component/skills/fullcalendar-web-component-upgrade-to-v7/SKILL.md`
- Customize a stock theme — `node_modules/@fullcalendar/web-component/skills/fullcalendar-web-component-theming/SKILL.md`

Still on v6? To keep your project intact for comparison, run `npm pack @fullcalendar/web-component@7` in a temporary directory, extract the tarball and point your agent to `package/skills/fullcalendar-web-component-upgrade-to-v7/SKILL.md`.

## Usage

Configure the `<full-calendar>` element with [options](https://fullcalendar.io/docs#toc), including one or more plugins:

```js
// plugins
import themePlugin from '@fullcalendar/web-component/themes/monarch' // YOUR THEME
import dayGridPlugin from '@fullcalendar/web-component/daygrid'

// stylesheets
import '@fullcalendar/web-component/skeleton.styles' // ALWAYS NEED SKELETON
import '@fullcalendar/web-component/themes/monarch/theme.styles' // YOUR THEME
import '@fullcalendar/web-component/themes/monarch/palettes/purple.css' // YOUR THEME'S PALETTE

// Register the element after loading its styles
import '@fullcalendar/web-component/global'

const fullCalendarElement = document.querySelector('full-calendar')
fullCalendarElement.options = {
  plugins: [themePlugin, dayGridPlugin],
  initialView: 'dayGridMonth',
  weekends: false,
  events: [
    { title: 'Meeting', start: new Date() }
  ]
}
```

Load `skeleton.styles` and `theme.styles` before registering the element. Registering the element immediately runs the constructor for any `<full-calendar>` tags already on the page.

Then, in your HTML:

```html
<full-calendar></full-calendar>
```

## Plugins

| Import                                    | Provides                                     |
| ----------------------------------------- | -------------------------------------------- |
| `@fullcalendar/web-component/daygrid`     | `dayGridDay`/`Week`/`Month`/`Year` views     |
| `@fullcalendar/web-component/timegrid`    | `timeGridDay`/`Week` views                   |
| `@fullcalendar/web-component/list`        | `listDay`/`Week`/`Month`/`Year` views        |
| `@fullcalendar/web-component/multimonth`  | `multiMonthYear` view                        |
| `@fullcalendar/web-component/interaction` | dragging, resizing, and date/event selection |

Themes are plugins too. `@fullcalendar/web-component/themes/classic`, `/monarch`, `/breezy`, `/forma`, and `/pulse` are available, each paired with a `theme.styles` module and a palette stylesheet.

To use a stock palette's dark colors, set `data-color-scheme="dark"` on `<full-calendar>` or an ancestor. Remove the attribute to inherit the page's scheme. The `colorScheme` option only sets an attribute inside the shadow root, where the page's palette CSS can't see it.

## Forking a Theme

To change a stock theme's colors as your own code, fork its palette into your project:

```sh
npx @fullcalendar/web-component theme-fork classic --palette-only --out src/calendar-theme
```

This writes the theme's `palette.css`, using `data-color-scheme` by default. Use `--color-scheme` to choose a different trigger. The command prints how to wire it in. For now the Web Component forks palettes only. `npx @fullcalendar/web-component theme-fork --help` lists the options, and `--list` the themes and palettes.

## Links

- [Web Component Documentation](https://fullcalendar.io/docs/web-component)
- [Web Component Scheduler Documentation](https://fullcalendar.io/docs/web-component#fullcalendar-premium)
- [Options Reference](https://fullcalendar.io/docs/all)
