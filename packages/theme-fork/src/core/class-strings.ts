/*
The strings in a fork's code that the CSS-module transform rewrites (class-tokens.ts), as the build
finds them (src/prepare/class-strings.ts) and ships them: in arrays rather than objects, each position
from the one before, so the numbers stay small.

- a string literal: [start, length, context?], its start from the end of the string before
- a template literal: [start, length, context, texts, expressions], its runs of text and its `${}`s as
  flat lists of start and end, from its own start
*/
export interface Range {
  start: number
  end: number
}

/*
A string the class transforms rewrite: a string literal, or a template literal with a `texts` entry
for each run of text between its `${}`s
*/
export interface ClassString {
  start: number
  end: number
  texts: Range[] // a string literal's inside, or a template literal's quasis
  expressions: Range[] | null // a template literal's `${}`s. null for a string literal
  context: 'join' | 'jsx' | null // an argument of `joinClassNames()`, or a JSX attribute's value
}

export type PackedClassString =
  | [number, number]
  | [number, number, ClassString['context']]
  | [number, number, ClassString['context'], number[], number[]]

export function unpackClassStrings(packed: PackedClassString[]): ClassString[] {
  let prevEnd = 0
  return packed.map(([startGap, length, context = null, texts, expressions]) => {
    const start = prevEnd + startGap
    const end = start + length
    prevEnd = end
    return {
      start,
      end,
      texts: texts ? toRanges(texts, start) : [{ start: start + 1, end: end - 1 }],
      expressions: expressions ? toRanges(expressions, start) : null,
      context,
    }
  })
}

/*
Positions in ascending order, each shipped as its distance from the one before
*/
export function unpackPositions(gaps: number[]): number[] {
  let pos = 0
  return gaps.map((gap) => (pos += gap))
}

function toRanges(flat: number[], from: number): Range[] {
  const ranges: Range[] = []
  for (let i = 0; i < flat.length; i += 2) {
    ranges.push({ start: from + flat[i], end: from + flat[i + 1] })
  }
  return ranges
}
