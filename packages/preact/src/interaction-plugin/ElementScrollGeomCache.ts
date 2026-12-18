/* eslint max-classes-per-file: "off" */

import { computeInnerRect } from '../util/dom-geom'
import { ElementScrollController } from '../common/scroll-controller'
import { computeElIsRtl } from '../util/dom-manip'
import { getNormalizedScrollX, setNormalizedScrollX } from '../scrollgrid/Scroller'
import { ScrollGeomCache } from './ScrollGeomCache'

export class ElementScrollGeomCache extends ScrollGeomCache {
  constructor(el: HTMLElement, doesListening: boolean, scrollLeftMode: 'native' | 'physical' = 'native') {
    super(
      scrollLeftMode === 'physical' && computeElIsRtl(el)
        ? new RtlPhysicalScrollController(el)
        : new ElementScrollController(el),
      doesListening,
    )
  }

  getEventTarget(): EventTarget {
    return (this.scrollController as ElementScrollController).el
  }

  computeClientRect() {
    return computeInnerRect((this.scrollController as ElementScrollController).el)
  }
}

// Normalized scroll X is the distance from the logical start (right in RTL).
// AutoScroller instead uses distances from the physical left for both directions.
class RtlPhysicalScrollController extends ElementScrollController {
  getScrollLeft() {
    return this.getMaxScrollLeft() - getNormalizedScrollX(this.el)
  }

  setScrollLeft(left: number) {
    setNormalizedScrollX(this.el, this.getMaxScrollLeft() - left)
  }
}
