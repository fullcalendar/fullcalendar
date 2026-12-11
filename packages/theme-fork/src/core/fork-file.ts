import type { PackedClassString } from './class-strings.ts'
import type { Edit } from './edits.ts'

/*
A stock theme's forks, as the build writes them (src/prepare/fork-files.ts): each file as a css fork in
TypeScript has it, with the stock theme's classes, and the edits that make every other fork of it.
Forking replays them, so it parses nothing. Every position is an index into the file's `code`.

A JavaScript fork applies the TypeScript strip's edits, then every fork its styling's. The build checks
every fork of each file is the one the writers make from the stock source (src/prepare/fork-files.ts).
*/
export interface ForkFile {
  name: string // ex: 'EventCalendar.tsx'. In a JavaScript fork, .tsx and .ts are .jsx and .js
  scheduler: boolean // only in a fork with the scheduler
  code: string
  // the strings whose classes a css fork prefixes, and a css-modules fork looks up
  // (core/class-tokens.ts). null for a framework that has no CSS modules (Angular)
  classStrings: PackedClassString[] | null
  // css: where else the prefix goes, before each class outside the class strings: in a Vue
  // template, or every class when there are none. Each from the one before
  prefixAt: number[]
  edits: {
    tailwind: Edit[]
    cssModules: Edit[] // the rest of a css-modules fork: the stylesheet's import, Vue's `:class` bindings
    javascript: Edit[] // none for a framework whose forks are always TypeScript
  }
}

/*
A stock theme's theme.css, as the build writes it for forks (src/prepare/stylesheets.ts): the rules a
fork with the scheduler uses, each class in a selector marked as `{{name}}`, the name escaped as a
selector has it, so a fork renames the classes without parsing the CSS (stylesheet.ts)
*/
export interface ThemeStylesheet {
  css: string
  edits: {
    noScheduler: Edit[] // the rules only the scheduler uses go
    cssModules: Edit[] // the rules with no class go, which a CSS module can't hold
  }
  classless: string // those rules, which a css-modules fork moves into palette.css
}
