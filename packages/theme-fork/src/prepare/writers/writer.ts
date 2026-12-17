import type { ComponentAdapter } from '../../core/framework.ts'
import type { Styling } from '../../core/types.ts'
import type { OptionEntry } from '../entries.ts'
import type { FragmentKind, MarkupUnit } from '../fragment.ts'

/*
How a framework's fork is written from a stock theme's source, at build time (assemble.ts): each
framework has its own writer, React and Preact one between them, and the component frameworks share how
the app's options merge into the theme's (components.ts). The build writes each fork it ships this way,
and the edits between them (fork-files.ts).
*/
export interface ForkWriter {
  adapter: ComponentAdapter // the framework's, as a fork reads it (src/frameworks/)

  // The fork's files, from the theme's pieces, without their provenance headers
  writeFiles(pieces: ForkPieces): Record<string, string>

  // Where each name a theme source imports comes from: the framework package, unless named here
  importSources?: Record<string, string>

  // Vue and Angular: the theme's content markup goes in the component's template, from the
  // hand-written fragment each theme's source carries (fragment.ts), and not in the options
  contentFragment?: FragmentKind

  // How far the component's template indents the content markup, so a line of it is measured where
  // it ends up
  markupIndent?: string
}

/*
What a written fork varies by. The classes' transform is the assembler's (assemble.ts)
*/
export interface WriteOptions {
  styling: Styling
  typescript: boolean
  scheduler: boolean
}

/*
A theme's code, cut into the pieces a fork's files are made of, with the class and TypeScript
transforms already applied.
*/
export interface ForkPieces {
  options: WriteOptions
  eventCalendar: ModulePieces
  scheduler: ModulePieces | null
}

export interface ModulePieces {
  pluginName: string // the plugin's `name`
  imports: ImportedName[] // the names it reads from the framework package and the like
  decls: string // the top-level consts before the plugin, each with its comments
  optionDefaults: string | null // the inside of the `optionDefaults` object, without its braces
  views: string | null // the inside of the `views` object

  // The same options, one by one, for the components, which write the theme's options themselves
  // rather than as a plugin (FORK-CLI.md, section 2)
  entries: OptionEntry[]
  viewEntries: OptionEntry[] // one per view
  functions: string // the helper functions after the plugin, like the SVG icons, with their heading
  fromEventCalendar: string[] // for the Scheduler: what it imports from the EventCalendar's file

  // Vue and Angular only, from the theme's content fragment:
  helpers: string // the fragment's declarations this file's markup reads, with their heading
  markup: MarkupUnit[] // its content markup, with the class transform applied
  markupReads: string[] // the theme's own declarations and imports the markup reads directly
}

export interface ImportedName {
  name: string
  isType: boolean
  source: string // the module, ex: '@fullcalendar/react'
}
