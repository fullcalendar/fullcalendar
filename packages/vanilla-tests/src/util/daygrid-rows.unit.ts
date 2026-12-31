import { expect, it } from 'vitest'
import { computeRowFromPosition } from '../../../preact/src/daygrid/components/util'

it('resolves a pixel exactly when every height through its row is known', () => {
  const rows = ['a', 'b'].map((key) => [
    { key, date: new Date(0), isMajor: false, isDisabled: false },
  ])

  // Exhaust both row sizes, every measurement subset, and every in-grid pixel.
  for (const first of [0, 10]) {
    for (const second of [0, 10]) {
      for (const heights of [
        new Map<string, number>(),
        new Map([['a', first]]),
        new Map([['b', second]]),
        new Map([['a', first], ['b', second]]),
      ]) {
        for (let y = 0; y < first + second; y++) {
          const known = heights.has('a') && (y < first || heights.has('b'))
          const hit = y < first
            ? { row: 0, top: 0, bottom: first }
            : { row: 1, top: first, bottom: first + second }

          expect(computeRowFromPosition(y, rows, heights)).toEqual(known ? hit : null)
        }
      }
    }
  }
})
