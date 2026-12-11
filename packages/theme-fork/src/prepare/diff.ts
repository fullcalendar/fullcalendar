import type { Edit } from '../core/edits.ts'

/*
The edits that turn one text into another, for the build to ship a fork's variants as edits of one file
(fork-files.ts). Myers' diff, by lines, then within each changed run of lines by words, spaces and
single symbols, so an edit covers only what changed, and the edits of two variants of the same file
rarely meet. Each change is an overwrite, a removal, or an insertion before the text after it.

With `wholeStrings`, a quoted string on a line is one item: for variants whose strings are the same,
so a string is never matched to part of another (a class string to a type's string literal)
*/
export function diffEdits(from: string, to: string, wholeStrings = false): Edit[] {
  const edits: Edit[] = []
  const fromLines = splitLines(from)
  const toLines = splitLines(to)
  const fromStarts = getStarts(fromLines)
  const toStarts = getStarts(toLines)

  for (const lineRun of diffSequences(fromLines, toLines)) {
    const fromStart = fromStarts[lineRun.fromStart]
    const fromText = from.slice(fromStart, fromStarts[lineRun.fromEnd])
    const toText = to.slice(toStarts[lineRun.toStart], toStarts[lineRun.toEnd])
    const fromTokens = tokenize(fromText, wholeStrings)
    const toTokens = tokenize(toText, wholeStrings)
    const fromTokenStarts = getStarts(fromTokens)
    const toTokenStarts = getStarts(toTokens)

    for (const run of diffSequences(fromTokens, toTokens)) {
      const start = fromStart + fromTokenStarts[run.fromStart]
      const end = fromStart + fromTokenStarts[run.fromEnd]
      const text = toText.slice(toTokenStarts[run.toStart], toTokenStarts[run.toEnd])
      if (start === end) {
        edits.push(['p', start, text])
      } else if (text) {
        edits.push(['o', start, end, text])
      } else {
        edits.push(['r', start, end])
      }
    }
  }
  return edits
}

interface Run {
  fromStart: number
  fromEnd: number
  toStart: number
  toEnd: number
}

/*
The runs of items that differ, in order, by Myers' O(ND) algorithm
*/
function diffSequences(from: string[], to: string[]): Run[] {
  // the common ends first, which is most of a file
  let head = 0
  while (head < from.length && head < to.length && from[head] === to[head]) {
    head++
  }
  let tail = 0
  while (tail < from.length - head && tail < to.length - head && from[from.length - 1 - tail] === to[to.length - 1 - tail]) {
    tail++
  }
  const a = from.slice(head, from.length - tail)
  const b = to.slice(head, to.length - tail)

  const runs: Run[] = []
  for (const run of diffMiddle(a, b)) {
    runs.push({ fromStart: run.fromStart + head, fromEnd: run.fromEnd + head, toStart: run.toStart + head, toEnd: run.toEnd + head })
  }
  return runs
}

function diffMiddle(a: string[], b: string[]): Run[] {
  const n = a.length
  const m = b.length
  if (!n && !m) {
    return []
  }
  const max = n + m
  const offset = max + 1
  const v = new Int32Array(2 * max + 3)
  const trace: Int32Array[] = []

  // forward, keeping each step's furthest points to walk back through
  let found = false
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice())
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1] < v[offset + k + 1])
        ? v[offset + k + 1]
        : v[offset + k - 1] + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v[offset + k] = x
      if (x >= n && y >= m) {
        found = true
        break
      }
    }
  }

  // back, marking each item kept, added or removed
  const removed = new Array<boolean>(n).fill(false)
  const added = new Array<boolean>(m).fill(false)
  let x = n
  let y = m
  for (let d = trace.length - 1; d > 0; d--) {
    const prev = trace[d]
    const k = x - y
    const prevK = k === -d || (k !== d && prev[offset + k - 1] < prev[offset + k + 1]) ? k + 1 : k - 1
    const prevX = prev[offset + prevK]
    const prevY = prevX - prevK
    while (x > prevX && y > prevY) {
      x--
      y--
    }
    if (x === prevX) {
      added[--y] = true
    } else {
      removed[--x] = true
    }
  }

  // the changed runs, between the kept items
  const runs: Run[] = []
  let i = 0
  let j = 0
  while (i < n || j < m) {
    if (i < n && j < m && !removed[i] && !added[j]) {
      i++
      j++
      continue
    }
    const run = { fromStart: i, fromEnd: i, toStart: j, toEnd: j }
    while (i < n && removed[i]) {
      i++
    }
    while (j < m && added[j]) {
      j++
    }
    run.fromEnd = i
    run.toEnd = j
    runs.push(run)
  }
  return runs
}

function splitLines(text: string): string[] {
  return text.match(/[^\n]*\n|[^\n]+$/g) || []
}

function tokenize(text: string, wholeStrings: boolean): string[] {
  const re = wholeStrings
    ? /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|\w+|[^\S\n]+|\n|[^\w\s]/g
    : /\w+|[^\S\n]+|\n|[^\w\s]/g
  return text.match(re) || []
}

function getStarts(items: string[]): number[] {
  const starts = [0]
  for (const item of items) {
    starts.push(starts[starts.length - 1] + item.length)
  }
  return starts
}
