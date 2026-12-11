import { MoreLinkContainer } from '../../common/MoreLinkContainer'
import { BaseComponent } from '../../vdom-util'
import { DateMarker, DateRange } from '@full-ui/headless-calendar'
import { Dictionary } from '../../options'
import { DateProfile } from '../../DateProfileGenerator'
import { EventSegUiInteractionState } from '../../component/DateComponent'
import { getEventRangeMeta } from '../../component-util/event-rendering'
import { SlicedCoordRange } from '../../coord-range'
import { StandardEvent } from '../../common/StandardEvent'
import { type RefObject } from 'react'
import { DEFAULT_TABLE_EVENT_TIME_FORMAT, hasListItemDisplay } from '../event-rendering'
import { DayRowEventRange, DayRowEventRangePart } from '../TableSeg'
import { DAY_GRID_CELL_CONTENT_Z_CLASS } from './z-index'
import { joinClassNames } from '../../util/html'

export interface DayGridMoreLinkProps {
  className?: string
  allDayDate: DateMarker
  segs: DayRowEventRangePart[]
  hiddenSegs: DayRowEventRange[]
  alignElRef: RefObject<HTMLElement>
  alignParentTop: string // for popover
  dateSpanProps?: Dictionary
  renderProps?: Dictionary // so can include a resource
  dateProfile: DateProfile
  todayRange: DateRange
  eventSelection: string
  eventDrag: EventSegUiInteractionState<SlicedCoordRange> | null
  eventResize: EventSegUiInteractionState<SlicedCoordRange> | null
  isNarrow: boolean
  isMicro: boolean
}

export class DayGridMoreLink extends BaseComponent<DayGridMoreLinkProps> {
  render() {
    let { props } = this

    return (
      <MoreLinkContainer
        display='row'
        className={joinClassNames(props.className, DAY_GRID_CELL_CONTENT_Z_CLASS)}
        isNarrow={props.isNarrow}
        isMicro={props.isMicro}
        dateProfile={props.dateProfile}
        todayRange={props.todayRange}
        allDayDate={props.allDayDate}
        segs={props.segs}
        hiddenSegs={props.hiddenSegs}
        alignElRef={props.alignElRef}
        alignParentTop={props.alignParentTop}
        dateSpanProps={props.dateSpanProps}
        renderProps={props.renderProps}
        popoverContent={() => (
          <>
            {props.segs.map((seg) => {
              let { eventRange } = seg
              let { instanceId } = eventRange.instance
              let isDragging = Boolean(props.eventDrag && props.eventDrag.affectedInstances[instanceId])
              let isResizing = Boolean(props.eventResize && props.eventResize.affectedInstances[instanceId])
              let isInvisible = isDragging || isResizing

              return (
                <div
                  key={instanceId}
                  role='listitem'
                  style={{
                    visibility: isInvisible ? 'hidden' : undefined,
                  }}
                >
                  <StandardEvent
                    display={hasListItemDisplay(seg, eventRange) ? 'list-item' : 'row'}
                    eventRange={eventRange}
                    isStart={seg.isStart}
                    isEnd={seg.isEnd}
                    isDragging={isDragging}
                    isResizing={isResizing}
                    isMirror={false}
                    isSelected={instanceId === props.eventSelection}
                    disableResizing // the popover shows one day, so a resize has nowhere to go, as in the time grid's popover
                    defaultTimeFormat={DEFAULT_TABLE_EVENT_TIME_FORMAT}
                    defaultDisplayEventEnd={false}
                    renderProps={props.renderProps}
                    {...getEventRangeMeta(eventRange, props.todayRange)}
                  />
                </div>
              )
            })}
          </>
        )}
      />
    )
  }
}
