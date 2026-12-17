
# FullCalendar Preact

FullCalendar Preact package for rendering a calendar

## Installation

```sh
npm install @fullcalendar/preact temporal-polyfill
```

## Coming from v6?

In v7, plugins like dayGrid and timeGrid are part of this package, imported from subpaths like `@fullcalendar/preact/daygrid`. The separate `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/interaction` (etc.) packages are FullCalendar v6. Don't install them with v7, and don't downgrade to v6: uninstall them and import plugins from `@fullcalendar/preact/daygrid`. See the [upgrade guide](https://fullcalendar.io/docs/upgrading-from-v6).

## Agent skills

Point your coding agent to the installed guide for your task.

- Upgrade from v6 to v7 — `node_modules/@fullcalendar/preact/skills/fullcalendar-preact-upgrade-to-v7/SKILL.md`
- Build a custom theme — `node_modules/@fullcalendar/preact/skills/fullcalendar-preact-theming/SKILL.md`

Still on v6? To keep your project intact for comparison, run `npm pack @fullcalendar/preact@7` in a temporary directory, extract the tarball and point your agent to `package/skills/fullcalendar-preact-upgrade-to-v7/SKILL.md`.

## Usage

Render a `FullCalendar` component with [options](https://fullcalendar.io/docs#toc), including one or more plugins:

```jsx
import FullCalendar from '@fullcalendar/preact'
import classicThemePlugin from '@fullcalendar/preact/themes/classic'
import dayGridPlugin from '@fullcalendar/preact/daygrid'

import '@fullcalendar/preact/skeleton.css'
import '@fullcalendar/preact/themes/classic/theme.css'
import '@fullcalendar/preact/themes/classic/palette.css'

<FullCalendar
  plugins={[
    dayGridPlugin,
    classicThemePlugin,
    // any other plugins
  ]}
  initialView='dayGridMonth'
  weekends={false}
  events={[
    { title: 'Meeting', start: new Date() },
  ]}
/>
```

## Plugins

| Import                             | Provides                                     |
| ---------------------------------- | -------------------------------------------- |
| `@fullcalendar/preact/daygrid`     | `dayGridDay`/`Week`/`Month`/`Year` views     |
| `@fullcalendar/preact/timegrid`    | `timeGridDay`/`Week` views                   |
| `@fullcalendar/preact/list`        | `listDay`/`Week`/`Month`/`Year` views        |
| `@fullcalendar/preact/multimonth`  | `multiMonthYear` view                        |
| `@fullcalendar/preact/interaction` | dragging, resizing, and date/event selection |

Themes are plugins too. `@fullcalendar/preact/themes/classic`, `/monarch`, `/breezy`, `/forma`, and `/pulse` are available, each paired with a `theme.css` and a palette stylesheet.

## Forking a Theme

To restyle a stock theme as your own code, fork it into your project:

```sh
npx @fullcalendar/preact theme-fork classic --out src/calendar-theme
```

This writes the theme's source as files you edit, with Tailwind 4 if your project has it and plain CSS otherwise (or CSS modules, with `--styling css-modules`), and prints how to wire them in. `npx @fullcalendar/preact theme-fork --help` lists the options, and `--list` the themes and palettes.

## Links

- [Preact Documentation](https://fullcalendar.io/docs/preact)
- [Preact Scheduler Documentation](https://fullcalendar.io/docs/preact#fullcalendar-premium)
- [Preact Example Project](https://github.com/fullcalendar/fullcalendar-examples/tree/main/preact)
- [Options Reference](https://fullcalendar.io/docs/all)
