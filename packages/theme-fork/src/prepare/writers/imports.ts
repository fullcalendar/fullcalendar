import { MAX_LINE_LENGTH } from '../../core/text.ts'
import type { ImportedName } from './writer.ts'

/*
The import lines of a fork's files, which every framework's writer formats the same way
*/

export function addImport(imports: ImportedName[], name: ImportedName): void {
  if (!imports.some((imported) => imported.name === name.name)) {
    imports.push(name)
  }
}

/*
One import line per module, the framework package first. Inside the braces, types first, then values,
each alphabetical.
*/
export function formatImports(imports: ImportedName[], defaultImport: string | null, packageName: string): string[] {
  const sources = [...new Set([packageName, ...imports.map((imported) => imported.source)])]
  const lines: string[] = []

  for (const source of sources) {
    const names = imports
      .filter((imported) => imported.source === source)
      .sort((a, b) => Number(b.isType) - Number(a.isType) || compareNames(a.name, b.name))
      .map((imported) => (imported.isType ? 'type ' : '') + imported.name)
    const defaultName = source === packageName ? defaultImport : null

    if (!names.length && !defaultName) {
      continue
    }
    if (!defaultName && names.every((name) => name.startsWith('type '))) {
      lines.push(formatImport('import type', null, names.map((name) => name.slice(5)), source))
    } else {
      lines.push(formatImport('import', defaultName, names, source))
    }
  }

  return lines
}

/*
On one line, or with a line per name when that's too long to read
*/
export function formatImport(keyword: string, defaultName: string | null, names: string[], source: string): string {
  const head = keyword + ' ' + (defaultName ? defaultName + (names.length ? ', ' : ' ') : '')
  const line = head + (names.length ? `{ ${names.join(', ')} } ` : '') + `from '${source}'`
  if (line.length <= MAX_LINE_LENGTH || names.length < 2) {
    return line
  }
  return `${head}{
${names.map((name) => `  ${name},`).join('\n')}
} from '${source}'`
}

function compareNames(a: string, b: string): number {
  const lowerA = a.toLowerCase()
  const lowerB = b.toLowerCase()
  return lowerA < lowerB ? -1 : lowerA > lowerB ? 1 : 0
}
