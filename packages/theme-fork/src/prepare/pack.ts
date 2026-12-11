import { type ClassString, type PackedClassString, unpackClassStrings, unpackPositions } from '../core/class-strings.ts'

/*
Packs a fork file's class strings and prefix positions as they ship (core/class-strings.ts), and checks
a fork unpacks them to the same
*/
export function packClassStrings(strings: ClassString[]): PackedClassString[] {
  let prevEnd = 0
  const packed = strings.map((string): PackedClassString => {
    const start = string.start - prevEnd
    const length = string.end - string.start
    prevEnd = string.end
    if (string.expressions) {
      const relative = (ranges: { start: number, end: number }[]) => (
        ranges.flatMap((range) => [range.start - string.start, range.end - string.start])
      )
      return [start, length, string.context, relative(string.texts), relative(string.expressions)]
    }
    return string.context ? [start, length, string.context] : [start, length]
  })
  if (JSON.stringify(unpackClassStrings(packed)) !== JSON.stringify(strings)) {
    throw new Error('The class strings don\'t unpack to what was packed')
  }
  return packed
}

export function packPositions(positions: number[]): number[] {
  const gaps = positions.map((pos, i) => pos - (i ? positions[i - 1] : 0))
  if (unpackPositions(gaps).join() !== positions.join()) {
    throw new Error('The positions don\'t unpack to what was packed')
  }
  return gaps
}
