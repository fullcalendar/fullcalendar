import { type OptionEntry, VIEWS_LEADING, formatObjectEntries, spreadLast } from '../entries.ts'
import { addImport } from './imports.ts'
import type { ImportedName, ModulePieces } from './writer.ts'

/*
Component forks join only the two calendar-wide classes. A caller's dayCellClass, for
example, still replaces the fork's, so edits to individual parts belong in the fork.
*/
export const MERGE_COMMENT = [
  'The app adds to `className` and `scopeClass`, replaces individual buttons and overrides options',
  'within each view. Other options replace the theme\'s.',
]

export function getComponentEntries(module: ModulePieces): OptionEntry[] {
  const entries = module.entries.map((entry) => {
    switch (entry.key) {
      case 'className':
        return { ...entry, value: joinRootClassName(entry.value) }
      case 'scopeClass':
        return { ...entry, value: `joinClassNames(${entry.value}, userScopeClass)` }
      case 'buttons':
        return { ...entry, value: spreadLast(entry.value, '...userButtons') }
      default:
        return entry
    }
  })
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
Keep the theme's classes inline in the fork. A theme gives either a string or a callback
that already joins classes. In both cases the app's callback gets the same display info.
*/
function joinRootClassName(value: string): string {
  const start = '(info) => joinClassNames('
  const app = "  typeof userClassName === 'function' ? userClassName(info) : userClassName,"
  if (value.startsWith(start) && value.endsWith(',\n)')) {
    return value.slice(0, -1) + app + '\n)'
  }
  if (!value.startsWith("'")) {
    throw new Error("Expected the theme's className to be a string or (info) => joinClassNames(...)")
  }
  return [start, `  ${value},`, app, ')'].join('\n')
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
  const keys: string[] = module.entries
    .map((entry) => entry.key)
    .filter((key) => key === 'className' || key === 'scopeClass' || key === 'buttons')
  if (module.viewEntries.length) {
    keys.push('views')
  }
  return keys
}

export function getComponentImports(module: ModulePieces, packageName: string): ImportedName[] {
  const imports = [...module.imports]
  if (module.entries.some(({ key }) => key === 'className' || key === 'scopeClass')) {
    addImport(imports, { name: 'joinClassNames', isType: false, source: packageName })
  }
  return imports
}

/*
Destructure only options that the fork merges. The rest pass through unchanged.
*/
export function getComponentParams(module: ModulePieces): string {
  const params = getMergedKeys(module).map((key) => `${key}: user${key.charAt(0).toUpperCase()}${key.slice(1)}`)
  params.push('...restOptions')
  return params.length > 3 ? `{\n    ${params.join(',\n    ')}\n  }` : `{ ${params.join(', ')} }`
}
