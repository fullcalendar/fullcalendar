import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-dom', () => ({
  flushSync: (callback: () => void) => callback(),
}))

type ResizeCallback = (entries: ResizeObserverEntry[], observer: ResizeObserver) => void

let deliverEntries: ResizeCallback

class FakeResizeObserver {
  constructor(callback: ResizeCallback) {
    deliverEntries = callback
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function createEntry(target: HTMLElement, width: number, height: number): ResizeObserverEntry {
  return {
    target,
    borderBoxSize: [{ inlineSize: width, blockSize: height }],
  } as unknown as ResizeObserverEntry
}

describe('resize-observer', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('skips entries for elements disconnected before delivery', async () => {
    vi.stubGlobal('ResizeObserver', FakeResizeObserver)
    const { watchSize } = await import('../../../preact/src/component-util/resize-observer')

    const deadEl = {} as HTMLElement
    const liveEl = {} as HTMLElement
    const deadCallback = vi.fn()
    const liveCallback = vi.fn()

    const disconnectDead = watchSize(deadEl, deadCallback)
    const disconnectLive = watchSize(liveEl, liveCallback)
    disconnectDead()

    // Firefox/Safari can still deliver the disconnected element in the same batch
    expect(() => {
      deliverEntries(
        [createEntry(deadEl, 100, 50), createEntry(liveEl, 300, 200)],
        {} as ResizeObserver,
      )
    }).not.toThrow()

    expect(deadCallback).not.toHaveBeenCalled()
    expect(liveCallback).toHaveBeenCalledWith(300, 200)

    disconnectLive()
  })
})