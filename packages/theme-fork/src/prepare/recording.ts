import { type Edit, EditableCode } from '../core/edits.ts'

/*
Records each edit made through it, so the build can replay them, or ship them for a fork to
*/
export class RecordingCode extends EditableCode {
  readonly edits: Edit[] = []

  override overwrite(start: number, end: number, text: string): void {
    super.overwrite(start, end, text)
    this.edits.push(['o', start, end, text])
  }

  override remove(start: number, end: number): void {
    super.remove(start, end)
    if (start !== end) {
      this.edits.push(['r', start, end])
    }
  }

  override appendLeft(pos: number, text: string): void {
    super.appendLeft(pos, text)
    this.edits.push(['a', pos, text])
  }

  override prependRight(pos: number, text: string): void {
    super.prependRight(pos, text)
    this.edits.push(['p', pos, text])
  }
}
