import { type OptionEntry, VIEWS_LEADING, formatObjectEntries, spreadLast } from '../entries.ts'
import type { ModulePieces } from './writer.ts'

/*
What the frameworks whose forks are components (React, Preact, Vue and Angular) share: the theme's
options are the component's, with the app's after them, so they replace them, except `buttons` and
`views`, which are merged one level deep, by button and by view. So an app's `eventClass` replaces
the theme's, where a plugin's would have joined it: Adam's call (2026-12-04), as in the shadcn and MUI
components, since an app rarely styles a calendar it has forked.
*/

/*
The options a component writes, with the app's `buttons` and `views` merged into the theme's: its
buttons after the theme's, and its options for each view after the theme's for that view
*/
export function getComponentEntries(module: ModulePieces): OptionEntry[] {
  const entries = module.entries.map((entry) => (
    entry.key === 'buttons' ? { ...entry, value: spreadLast(entry.value, '...userButtons') } : entry
  ))
  if (module.viewEntries.length) {
    const viewEntries = module.viewEntries.map((entry) => ({
      ...entry,
      value: spreadLast(entry.value, `...userViews?.${entry.key}`),
    }))
    const value = ['{', '  ...userViews,', formatObjectEntries(viewEntries, '  '), '}'].join('\n')
    entries.push(getViewsEntry(value))
  }
  return entries
}

/*
The `views` option, its views written as `value`
*/
export function getViewsEntry(value: string): OptionEntry {
  return { leading: VIEWS_LEADING, key: 'views', value }
}

/*
The options whose app values are merged into the theme's, rather than replacing them
*/
export function getMergedKeys(module: ModulePieces): string[] {
  const keys: string[] = []
  if (module.entries.some((entry) => entry.key === 'buttons')) {
    keys.push('buttons')
  }
  if (module.viewEntries.length) {
    keys.push('views')
  }
  return keys
}

/*
The variable an app's value of a merged option is destructured into, ex: userButtons
*/
export function userVar(key: string): string {
  return 'user' + key.charAt(0).toUpperCase() + key.slice(1)
}
