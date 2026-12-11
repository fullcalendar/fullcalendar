import { tidy } from './text.ts'

/*
What every fork's files get, whatever the framework: a provenance header, tidy blank lines, and an
order to list them in
*/
export function finishFiles(files: Record<string, string>, header: string[]): Record<string, string> {
  const finished: Record<string, string> = {}
  for (const fileName of sortFileNames(Object.keys(files))) {
    finished[fileName] = tidy(addHeader(fileName, header, files[fileName]))
  }
  return finished
}

function addHeader(fileName: string, lines: string[], text: string): string {
  if (/\.(vue|html)$/.test(fileName)) {
    const safeLines = lines.map((line) => line.replace(/--(!?)>/g, '--$1\\>')) // a path can't end the comment
    return '<!--\n' + safeLines.join('\n') + '\n-->\n\n' + text
  }
  if (/\.(css)$/.test(fileName)) {
    const safeLines = lines.map((line) => line.replaceAll('*/', '*\\/')) // a path can't end the comment
    return '/*\n' + safeLines.join('\n') + '\n*/\n\n' + text
  }
  return lines.map((line) => '// ' + line).join('\n') + '\n\n' + text
}

/*
Components first, then stylesheets, so a caller listing them reads them in a useful order
*/
function sortFileNames(names: string[]): string[] {
  const rank = (name: string) => (name.endsWith('.css') ? (name === 'palette.css' ? 2 : 1) : 0)
  return names.sort((a, b) => rank(a) - rank(b))
}
