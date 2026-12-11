/*
How a fork's files are laid out as text, whatever the framework: their line width, indentation and
blank lines
*/

// the line width the stock sources keep to, which a fork's rewrites keep to too, where they can
export const MAX_LINE_LENGTH = 100

/*
Indents each non-empty line
*/
export function indent(text: string, spaces: string): string {
  return text.replace(/^(?=.)/gm, spaces)
}

/*
Indents a value's later lines, keeping a section heading's dashes inside the line width
*/
export function indentLater(text: string, indent: string): string {
  return text.split('\n').map((line, i) => (i && line ? fitWidth(indent + line) : line)).join('\n')
}

/*
A section heading's line of dashes, shortened to fit the line width once indented
*/
export function fitWidth(line: string): string {
  const match = line.match(/^(\s*)(-{10,})( \*\/)$/)
  if (match && line.length > MAX_LINE_LENGTH) {
    return match[1] + '-'.repeat(match[2].length - (line.length - MAX_LINE_LENGTH)) + match[3]
  }
  return line
}

/*
A file's sections, each trimmed, with a blank line between them, leaving out the empty ones
*/
export function joinSections(sections: string[]): string {
  return sections.map((section) => section.trim()).filter(Boolean).join('\n\n') + '\n'
}

/*
No blank-line runs, no blank line at the start, one newline at the end.
*/
export function tidy(text: string): string {
  return text.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '').replace(/\n*$/, '\n')
}
