
# FullCalendar (Vanilla JS)

FullCalendar Vanilla JS package for rendering a calendar

## Installation

```sh
npm install fullcalendar temporal-polyfill
```

## Coming from v6?

In v7, plugins like dayGrid and timeGrid are part of this package, imported from subpaths like `fullcalendar/daygrid`. The separate `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/interaction` (etc.) packages are FullCalendar v6. Don't install them with v7, and don't downgrade to v6: uninstall them and import plugins from `fullcalendar/daygrid`. See the [upgrade guide](https://fullcalendar.io/docs/upgrading-from-v6).

## Agent skills

Point your coding agent to the installed guide for your task.

- Upgrade from v6 to v7 — `node_modules/fullcalendar/skills/fullcalendar-vanilla-upgrade-to-v7/SKILL.md`
- Build a custom theme — `node_modules/fullcalendar/skills/fullcalendar-vanilla-theming/SKILL.md`

Still on v6? To keep your project intact for comparison, run `npm pack fullcalendar@7` in a temporary directory, extract the tarball and point your agent to `package/skills/fullcalendar-vanilla-upgrade-to-v7/SKILL.md`.

## Usage

First, ensure there's a DOM element for your calendar to render into:

```html
<body>
  <div id='calendar'></div>
</body>
```

Then, instantiate a Calendar object with [options](https://fullcalendar.io/docs#toc) and call its `render` method:

```js
import { Calendar } from 'fullcalendar'
import dayGridPlugin from 'fullcalendar/daygrid'
import classicThemePlugin from 'fullcalendar/themes/classic'

import 'fullcalendar/skeleton.css'
import 'fullcalendar/themes/classic/theme.css'
import 'fullcalendar/themes/classic/palette.css'

const calendarEl = document.getElementById('calendar')
const calendar = new Calendar(calendarEl, {
  plugins: [
    dayGridPlugin,
    classicThemePlugin,
    // any other plugins
  ],
  initialView: 'dayGridMonth',
  weekends: false,
  events: [
    { title: 'Meeting', start: new Date() }
  ]
})

calendar.render()
```

## Plugins

| Import                     | Provides                                     |
| -------------------------- | -------------------------------------------- |
| `fullcalendar/daygrid`     | `dayGridDay`/`Week`/`Month`/`Year` views     |
| `fullcalendar/timegrid`    | `timeGridDay`/`Week` views                   |
| `fullcalendar/list`        | `listDay`/`Week`/`Month`/`Year` views        |
| `fullcalendar/multimonth`  | `multiMonthYear` view                        |
| `fullcalendar/interaction` | dragging, resizing, and date/event selection |

Themes are plugins too. `fullcalendar/themes/classic`, `/monarch`, `/breezy`, `/forma`, and `/pulse` are available, each paired with a `theme.css` and a palette stylesheet.

## Forking a Theme

To restyle a stock theme as your own code, fork it into your project:

```sh
npx fullcalendar theme-fork classic --out src/calendar-theme
```

This writes the theme's source as files you edit, with Tailwind 4 if your project has it and plain CSS otherwise (or CSS modules, with `--styling css-modules`), and prints how to wire them in. `npx fullcalendar theme-fork --help` lists the options, and `--list` the themes and palettes.

## Links

- [Documentation](https://fullcalendar.io/docs/getting-started)
- [Scheduler Documentation](https://fullcalendar.io/docs/premium)
- [Options Reference](https://fullcalendar.io/docs/all)
