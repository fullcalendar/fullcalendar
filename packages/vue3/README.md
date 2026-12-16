
# FullCalendar Vue 3 Component

FullCalendar Vue package for rendering a calendar

## Installation

```sh
npm install @fullcalendar/vue3 temporal-polyfill
```

## Coming from v6?

In v7, plugins like dayGrid and timeGrid are part of this package, imported from subpaths like `@fullcalendar/vue3/daygrid`. The separate `@fullcalendar/core`, `@fullcalendar/daygrid`, `@fullcalendar/interaction` (etc.) packages are FullCalendar v6. Don't install them with v7, and don't downgrade to v6: uninstall them and import plugins from `@fullcalendar/vue3/daygrid`. See the [upgrade guide](https://fullcalendar.io/docs/upgrading-from-v6).

## Agent skills

Point your coding agent to the installed guide for your task.

- Upgrade from v6 to v7 — `node_modules/@fullcalendar/vue3/skills/fullcalendar-vue3-upgrade-to-v7/SKILL.md`
- Build a custom theme — `node_modules/@fullcalendar/vue3/skills/fullcalendar-vue3-theming/SKILL.md`

Still on v6? To keep your project intact for comparison, run `npm pack @fullcalendar/vue3@7` in a temporary directory, extract the tarball and point your agent to `package/skills/fullcalendar-vue3-upgrade-to-v7/SKILL.md`.

## Usage

Render a `FullCalendar` component with [options](https://fullcalendar.io/docs#toc), including one or more plugins:

```vue
<script>
import FullCalendar from '@fullcalendar/vue3'
import classicThemePlugin from '@fullcalendar/vue3/themes/classic'
import dayGridPlugin from '@fullcalendar/vue3/daygrid'

import '@fullcalendar/vue3/skeleton.css'
import '@fullcalendar/vue3/themes/classic/theme.css'
import '@fullcalendar/vue3/themes/classic/palette.css'

export default {
  components: {
    FullCalendar // make the <FullCalendar> tag available
  },
  data: function() {
    return {
      calendarOptions: {
        plugins: [classicThemePlugin, dayGridPlugin],
        initialView: 'dayGridMonth',
        weekends: false,
        events: [
          { title: 'Meeting', start: new Date() }
        ]
      }
    }
  }
}
</script>

<template>
  <h1>Demo App</h1>
  <FullCalendar :options='calendarOptions' />
</template>
```

You can even supply [named-slot](https://vuejs.org/guide/components/slots.html#named-slots) templates:

```vue
<template>
  <h1>Demo App</h1>
  <FullCalendar :options='calendarOptions'>
    <template v-slot:eventContent='arg'>
      <b>{{ arg.timeText }}</b>
      <i>{{ arg.event.title }}</i>
    </template>
  </FullCalendar>
</template>
```

## Plugins

| Import                           | Provides                                     |
| -------------------------------- | -------------------------------------------- |
| `@fullcalendar/vue3/daygrid`     | `dayGridDay`/`Week`/`Month`/`Year` views     |
| `@fullcalendar/vue3/timegrid`    | `timeGridDay`/`Week` views                   |
| `@fullcalendar/vue3/list`        | `listDay`/`Week`/`Month`/`Year` views        |
| `@fullcalendar/vue3/multimonth`  | `multiMonthYear` view                        |
| `@fullcalendar/vue3/interaction` | dragging, resizing, and date/event selection |

Themes are plugins too. `@fullcalendar/vue3/themes/classic`, `/monarch`, `/breezy`, `/forma`, and `/pulse` are available, each paired with a `theme.css` and a palette stylesheet.

## Forking a Theme

To restyle a stock theme as your own code, fork it into your project:

```sh
npx @fullcalendar/vue3 theme-fork classic --out src/calendar-theme
```

This writes the theme's source as files you edit, with Tailwind 4 if your project has it and plain CSS otherwise (or CSS modules, with `--styling css-modules`), and prints how to wire them in. `npx @fullcalendar/vue3 theme-fork --help` lists the options, and `--list` the themes and palettes.

## Links

- [Vue Documentation](https://fullcalendar.io/docs/vue)
- [Vue Scheduler Documentation](https://fullcalendar.io/docs/vue#fullcalendar-premium)
- [Vue Example Project](https://github.com/fullcalendar/fullcalendar-examples/tree/main/vue3)
- [Options Reference](https://fullcalendar.io/docs/all)
