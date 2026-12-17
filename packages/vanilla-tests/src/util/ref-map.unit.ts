import { describe, expect, it } from 'vitest'
import { RefMap } from '../../../preact/src/util/RefMap'

describe('RefMap', () => {
  it('keeps one ref callback per key through StrictMode\'s mount, unmount and mount', () => {
    const calls: (string | null)[] = []
    const refMap = new RefMap<string, string>((val) => {
      calls.push(val)
    })

    const ref = refMap.createRef('a')
    ref('el') // StrictMode calls the same ref with the element, null, then the element again
    ref(null)
    ref('el')

    expect(refMap.createRef('a')).toBe(ref) // so the next render doesn't see a changed ref
    expect(refMap.current.get('a')).toBe('el')
    expect(calls).toEqual(['el', null, 'el'])
  })

  it('drops a key\'s callback once its element is gone', () => {
    const refMap = new RefMap<string, string>()

    const ref = refMap.createRef('a')
    ref('el')
    ref(null)

    expect(refMap.current.has('a')).toBe(false)
    expect(refMap.createRef('a')).not.toBe(ref)
  })
})
