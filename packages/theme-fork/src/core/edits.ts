/*
A string and its edits, made by positions in the original string, as magic-string makes them. The
generator needs only magic-string's edits and `slice()`, without its source maps, and this does the
same in a few lines:

- `overwrite()` and `remove()` replace a range, and drop the text inserted inside it or at its edges
- `appendLeft(i)` inserts text that goes with the character before `i`, `prependRight(i)` with the one
  after it: a slice ending at `i` has the first, a slice starting at `i` the second
- splitting the text an `overwrite()` wrote (an edit or an insertion strictly inside its range) throws,
  as it does in magic-string, since the edit would be lost
- a slice that starts or ends strictly inside an overwritten or removed range throws, as in
  magic-string, since a slice of what's gone would be wrong (an option the Tailwind transform removed,
  sliced as an empty value)

The build records the edits it computes from the parsed source (`Edit`), and the generator replays
them with `apply()` (src/prepare/).
*/
export type Edit =
  | ['o', number, number, string] // overwrite
  | ['r', number, number] // remove
  | ['a', number, string] // appendLeft
  | ['p', number, string] // prependRight

export class EditableCode {
  readonly original: string
  private content: string[] // per character, its text now: itself, '' when removed, or an overwrite's text
  private intros: string[] // per position, the text prepended to the right of it. The last is after everything
  private outros: string[] // per position, the text appended to the left of it. The first is before everything
  private owners: Int32Array // per character, the start of the overwrite whose text it's part of, or -1
  private editStarts: Int32Array // per character, where the last overwrite or removal of it starts, or -1
  private editEnds: Int32Array // and ends

  constructor(original: string, from?: EditableCode) {
    this.original = original
    if (from) {
      this.content = from.content.slice()
      this.intros = from.intros.slice()
      this.outros = from.outros.slice()
      this.owners = from.owners.slice()
      this.editStarts = from.editStarts.slice()
      this.editEnds = from.editEnds.slice()
    } else {
      this.content = original.split('')
      this.intros = new Array(original.length + 1).fill('')
      this.outros = new Array(original.length + 1).fill('')
      this.owners = new Int32Array(original.length).fill(-1)
      this.editStarts = new Int32Array(original.length).fill(-1)
      this.editEnds = new Int32Array(original.length).fill(-1)
    }
  }

  clone(): EditableCode {
    return new EditableCode(this.original, this)
  }

  overwrite(start: number, end: number, text: string): void {
    if (start >= end) {
      throw new Error(`Can't overwrite the empty range ${start}-${end}`)
    }
    this.clear(start, end)
    this.content[start] = text
    if (text) {
      this.owners.fill(start, start, end)
    }
  }

  remove(start: number, end: number): void {
    if (start !== end) {
      this.clear(start, end)
    }
  }

  appendLeft(pos: number, text: string): void {
    this.checkBounds(pos, pos)
    this.checkSplit(pos)
    this.outros[pos] += text
  }

  prependRight(pos: number, text: string): void {
    this.checkBounds(pos, pos)
    this.checkSplit(pos)
    this.intros[pos] = text + this.intros[pos]
  }

  apply(edits: Edit[]): void {
    for (const edit of edits) {
      switch (edit[0]) {
        case 'o': this.overwrite(edit[1], edit[2], edit[3]); break
        case 'r': this.remove(edit[1], edit[2]); break
        case 'a': this.appendLeft(edit[1], edit[2]); break
        case 'p': this.prependRight(edit[1], edit[2]); break
      }
    }
  }

  slice(start: number, end: number): string {
    this.checkBounds(start, end)
    if (start < end) {
      if (this.editStarts[start] !== -1 && this.editStarts[start] !== start) {
        throw new Error(`Can't slice from ${start}, inside what an edit replaced`)
      }
      if (this.editEnds[end - 1] !== -1 && this.editEnds[end - 1] !== end) {
        throw new Error(`Can't slice to ${end}, inside what an edit replaced`)
      }
    }
    let text = ''
    for (let i = start; i < end; i++) {
      text += this.intros[i] + this.content[i] + this.outros[i + 1]
    }
    return text
  }

  toString(): string {
    let text = ''
    for (let i = 0; i < this.original.length; i++) {
      text += this.intros[i] + this.content[i] + this.outros[i + 1]
    }
    return this.outros[0] + text + this.intros[this.original.length]
  }

  private clear(start: number, end: number): void {
    this.checkBounds(start, end)
    this.checkSplit(start)
    this.checkSplit(end)
    for (let i = start; i < end; i++) {
      this.content[i] = ''
      this.intros[i] = ''
      this.outros[i + 1] = ''
      this.owners[i] = -1
    }
    this.editStarts.fill(start, start, end)
    this.editEnds.fill(end, start, end)
  }

  private checkBounds(start: number, end: number): void {
    if (!(start >= 0 && end <= this.original.length && start <= end)) {
      throw new Error(`The range ${start}-${end} is out of bounds`)
    }
  }

  private checkSplit(pos: number): void {
    const owner = pos < this.original.length ? this.owners[pos] : -1
    if (owner !== -1 && owner !== pos) {
      throw new Error(`Can't edit at ${pos}, inside the text an earlier edit wrote at ${owner}`)
    }
  }
}
