# @fullcalendar/theme-fork

Generates a fork of a FullCalendar stock theme: the theme's own source, as files an app keeps and edits
as its own code, in the app's framework and styling method.

Most people run it through their framework package's CLI, `npx @fullcalendar/react theme-fork classic`.
This package is the JavaScript API under that command, which runs in a browser as well as in Node.

```js
import { forkTheme } from '@fullcalendar/theme-fork/react'

const { files, command, instructions, warnings } = forkTheme({
  theme: 'classic', // classic, monarch, forma, breezy or pulse
  styling: 'css', // tailwind, css or css-modules
  colorScheme: 'class', // how the app switches to dark mode: prop, class, attr or media
  darkClass: 'dark',
})

// files: { 'EventCalendar.tsx': '…', 'Scheduler.tsx': '…', 'theme.css': '…', 'palette.css': '…' }
// command: 'npx @fullcalendar/react theme-fork classic --out . --styling css --color-scheme class --dark-class dark --ts --scheduler',
//   the CLI command that writes the same files
// instructions: what the app removes, imports and renders in place of the stock theme, and, in Vue
//   and Angular, that its own content markup moves into the fork
```

Each framework has its own entry point, which carries only that framework's templates:
`@fullcalendar/theme-fork/react`, `/preact`, `/vue3`, `/angular`, `/vanilla`, `/web-component` and `/mui`.

| Entry point         | Files                                                               | Notes                                                                   |
| ------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `/react`, `/preact` | `EventCalendar.tsx`, `Scheduler.tsx` (or `.jsx`)                    | Components with the theme's options as props                            |
| `/vue3`             | `EventCalendar.vue`, `Scheduler.vue`                                | Content markup as slots. `<script setup>`, with `lang="ts"` or not      |
| `/angular`          | `event-calendar.component.ts` and `.html`, the same for `scheduler` | Content markup as `<ng-template>`s. Always TypeScript, no `css-modules` |
| `/vanilla`          | `event-calendar.ts`, `scheduler.ts` (or `.js`)                      | Plugin modules, content as `h()` calls                                  |
| `/web-component`    | `palette.css`                                                       | Palette-only forks only                                                 |
| `/mui`              | `EventCalendar.tsx`, `Scheduler.tsx` and the files they're made of  | @fullcalendar/mui's components, which include no plugins: the app passes them. No palettes |

## Options

| Option        | Values                                                             | Default                                 |
| ------------- | ------------------------------------------------------------------ | --------------------------------------- |
| `theme`       | `classic`, `monarch`, `forma`, `breezy`, `pulse`                   | required                                |
| `colorScheme` | `prop` (`[data-color-scheme=dark]`), `class`, `attr`, `media`      | required except for MUI and Web Component |
| `darkClass`   | a class name, without the dot                                      | required with `class`                   |
| `darkAttr`    | an attribute name, matched as `[<darkAttr>=dark]`                  | required with `attr` except for Web Component |
| `styling`     | `tailwind` (Tailwind 4), `css`, `css-modules`                      | required, unless `paletteOnly`          |
| `palette`     | the theme's palette names, from `listThemes()`                     | the theme's default. Classic and MUI take none |
| `paletteOnly` | write only `palette.css`                                           | `false`                                 |
| `typescript`  | TypeScript or JavaScript                                           | `true`                                  |
| `scheduler`   | also write `Scheduler`, for the premium views                      | `true`                                  |
| `prefix`      | class prefix for a full `css` fork only                             | `fc-<theme>-`                           |
| `outDir`      | where the files go, for the provenance header and the wiring steps | `.`                                     |

MUI takes no color scheme. For the Web Component, pass `paletteOnly: true` and choose
`attr` (default), `class` or `media`. Supply `darkClass` only with `class` and `darkAttr` only with `attr`.
Its palette defaults to `data-color-scheme="dark"` on `<full-calendar>` or an ancestor.
The `prop` mode is unavailable because page CSS can't see inside the shadow root.

If an option is missing or invalid, `forkTheme` throws a `ThemeForkError`. The API and CLI share
three input error codes.

| Code | When it applies |
| --- | --- |
| `INPUT_MISSING` | A required choice is missing, such as the theme. |
| `INVALID_INPUT` | A value is unknown or malformed, such as a misspelled theme or an invalid CSS prefix. |
| `UNSUPPORTED_VARIANT` | The combination is unavailable, such as CSS modules in Angular or a prefix on a Tailwind or palette-only fork. |

## The CLI

`src/cli/` is the command each framework package runs as its `bin`, `npx @fullcalendar/<framework>
theme-fork <theme> [options]` (`--help` lists the options). The build bundles it with each framework's
entry point into one self-contained Node script, `bin/<framework>.js`, which the framework package's
own build copies in as `bin/fork.js` (`standard/scripts/src/pkg/fork-bin.ts`, and Angular's
`scripts/postprocess-dist.ts`). So the CLI runs offline at the installed version, and the framework
packages don't depend on this one. It runs on Node 18.3 and later.

With `--json`, read `instructions.steps` on success and `error.code` and `error.message` on failure.
Unknown flags and conflicting flags such as `--ts --js` produce `INVALID_INPUT`. The CLI includes
the output directory in `instructions.addImports` and `instructions.components[].file`. The JS API
returns those paths relative to the fork directory.

## Development

```sh
pnpm test                 # every combination, stylesheets, type-checks (tsc, vue-tsc, ngc) against the built packages
pnpm typecheck            # tsc over the source, the scripts and both test suites (pnpm test runs it first)
pnpm test:render          # renders Classic's forks next to the stock theme in Chromium: each framework and styling
pnpm test:render:preact10 # Classic on the older supported Preact peer
pnpm test:render:full     # the same for every theme and palette (before a release)
pnpm test:release         # test packed CLIs and render their forks on both Preact majors (after a root pnpm build)
pnpm samples              # writes sample forks for reading, into .planning/theme-fork/samples/
pnpm build
```

The rendering checks (`tests-render/`, the forks in `tests-render/matrix.ts`) compare every element's
attributes, text and computed style, `::before` and `::after` included, rather than screenshots, which
they also take (`.screenshots/`). Tailwind forks are compiled with Tailwind 4 as a production build, and
may differ from the stock theme only in ways `getTailwindDifferences()` in `tests-render/lib.ts` lists,
none drawn. CI runs `test` and `test:render` with `THEME_FORK_SKIP_ANGULAR=1`, since it doesn't build
`@fullcalendar/angular`. The release workflow and `scripts/bin/check-release.sh` run `test` and
`test:render:full`. Both workflows and the local script also run `test:render:preact10` to check
Classic against Preact 10. To run all three checks against packed forks locally, use `test:release`.

The templates are the stock themes in `standard/packages/preact/src/themes/`, read by
`scripts/generate-templates.ts` into `src/templates/*.generated.ts` before the tests and the build. Vue's
and Angular's content markup is written by hand beside each theme, in `content.vue` and
`content.angular.html` (the format is in `src/prepare/fragment.ts`), and checked against the theme's JSX by
`pnpm test:render:full`.

An MUI theme is a set of React components already (`theming/ui-mui/src/<theme>/`), so `/mui` forks it
file by file (`src/prepare/mui.ts`): the internal `EventCalendarNoPlugins` and
`SchedulerNoPlugins` under the stock components, written as `EventCalendar` and `Scheduler`, with the
files they import, their classes transformed as the other forks' are. `tests-render/mui.test.tsx`
renders them next to the stock components. `@fullcalendar/mui` isn't a dependency: the tests resolve
`@mui/material` from its install.

The forks are written when the package is built, not when forking: `src/prepare/` reads each theme
source with `@babel/parser` (`src/prepare/theme-source.ts`), each framework's writer
(`src/prepare/writers/`) writes its fork, and the build ships each file as a css fork in TypeScript
has it, with the edits to its Tailwind, CSS-module and JavaScript forks, worked out by writing those
too and diffing them (`src/prepare/fork-files.ts`, the format in `src/core/fork-file.ts`), and
`theme.css` with its classes marked, as forks keep it (`src/prepare/stylesheets.ts`). Forking
(`src/core/generate.ts`) replays the edits, adds a css fork's prefix, and makes a CSS-module fork's
lookups, so the published package has no dependencies, and `tests/browser.test.ts` fails if a parser
or the build's own code comes back. The build checks every Tailwind and css fork of each file, in
either language, is the one the writers make from the stock source.

`node scripts/capture-matrix.ts <dir>` writes every fork in the test matrix (and every palette, color
scheme and refusal) to a directory, one JSON file per case. Run it before and after a refactor and
`diff -r` the two.
