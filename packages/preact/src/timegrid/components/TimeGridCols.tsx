import { Duration, DateMarker, DateRange, addDurations, multiplyDuration, subtractDurations, wholeDivideDurations } from '@full-ui/headless-calendar'
import { joinClassNames } from '../../util/html'
import { DateComponent, EventSegUiInteractionState } from '../../component/DateComponent'
import { DateProfile } from '../../DateProfileGenerator'
import { DayTableCell } from '../../daygrid/DayTableModel'
import { EventRangeProps } from '../../component-util/event-rendering'
import { Hit } from '../../interactions/hit'
import { isPropsEqualShallow } from '../../util/object'
import { memoize } from '../../util/memoize'
import { computeColFromPosition, getCellEl } from '../../daygrid/components/util'
import classNames from '../../styles.module.css'
import { TimeGridRange } from '../TimeColsSeg'
import { TimeGridCol } from './TimeGridCol'

export interface TimeGridColsProps {
  dateProfile: DateProfile
  nowDate: DateMarker
  nowMs?: number
  todayRange: DateRange
  cells: DayTableCell[]
  slatCnt: number
  forPrint: boolean
  isHitComboAllowed?: (hit0: Hit, hit1: Hit) => boolean
  role?: string
  className?: string

  // content
  fgEventSegsByCol: (TimeGridRange & EventRangeProps)[][]
  bgEventSegsByCol: (TimeGridRange & EventRangeProps)[][]
  businessHourSegsByCol: (TimeGridRange & EventRangeProps)[][]
  nowIndicatorSegsByCol: TimeGridRange[][]
  dateSelectionSegsByCol: (TimeGridRange & EventRangeProps)[][]
  eventDragByCol: EventSegUiInteractionState<TimeGridRange>[]
  eventResizeByCol: EventSegUiInteractionState<TimeGridRange>[]
  eventSelection: string

  // dimensions
  colWidth?: number
  slatHeight: number | undefined
  cellIsNarrow: boolean
  cellIsMicro: boolean
}

export class TimeGridCols extends DateComponent<TimeGridColsProps> { // TODO: rename to TimeGridRow
  // memo
  private processSlotOptions = memoize(processSlotOptions)

  // refs
  private rootEl: HTMLElement

  render() {
    const { props } = this

    return (
      <div
        role={props.role as any /* !!! */}
        className={joinClassNames(props.className, classNames.flexRow)}
        ref={this.handleRootEl}
      >
        {props.cells.map((cell, col) => (
          <TimeGridCol
            key={cell.key}
            dateProfile={props.dateProfile}
            nowDate={props.nowDate}
            nowMs={props.nowMs}
            todayRange={props.todayRange}
            date={cell.date}
            isMajor={cell.isMajor}
            slatCnt={props.slatCnt}
            renderProps={cell.renderProps}
            attrs={cell.attrs}
            dateSpanProps={cell.dateSpanProps}
            forPrint={props.forPrint}
            borderStart={Boolean(col)}
            isNarrow={props.cellIsNarrow}
            isMicro={props.cellIsMicro}

            // content
            fgEventSegs={props.fgEventSegsByCol[col]}
            bgEventSegs={props.bgEventSegsByCol[col]}
            businessHourSegs={props.businessHourSegsByCol[col]}
            nowIndicatorSegs={props.nowIndicatorSegsByCol[col]}
            dateSelectionSegs={props.dateSelectionSegsByCol[col]}
            eventDrag={props.eventDragByCol[col]}
            eventResize={props.eventResizeByCol[col]}
            eventSelection={props.eventSelection}

            // dimensions
            width={props.colWidth}
            slatHeight={props.slatHeight}
          />
        ))}
      </div>
    )
  }

  handleRootEl = (el: HTMLElement | null) => {
    this.rootEl = el

    if (el) {
      this.context.registerInteractiveComponent(this, {
        el,
        isHitComboAllowed: this.props.isHitComboAllowed,
      })
    } else {
      this.context.unregisterInteractiveComponent(this)
    }
  }

  queryHit(isRtl: boolean, positionLeft: number, positionTop: number, elWidth: number): Hit | null {
    const { dateProfile, cells, colWidth, slatHeight, slatCnt } = this.props
    const { dateEnv, options } = this.context
    const { snapDuration, snapsPerSlot, slotsPerSnap } = this.processSlotOptions(
      options.slotDuration,
      options.snapDuration,
      dateProfile.slotMinTime,
      dateProfile.slotMaxTime,
      slatCnt,
    )

    const colCount = cells.length
    const { col, left, right } = computeColFromPosition(positionLeft, elWidth, colWidth, colCount, isRtl)
    const cell = cells[col]

    if (cell.isInert) {
      return null
    }

    const slatIndex = Math.floor(positionTop / slatHeight)
    let snapIndex: number
    let snapHeight: number
    let snapTop: number

    if (slotsPerSnap > 1) {
      snapIndex = Math.floor(slatIndex / slotsPerSnap)
      snapHeight = slatHeight * slotsPerSnap
      snapTop = snapIndex * snapHeight
    } else {
      const slatTop = slatIndex * slatHeight
      const partial = (positionTop - slatTop) / slatHeight // floating point number between 0 and 1
      const localSnapIndex = Math.floor(partial * snapsPerSlot) // the snap # relative to start of slat
      snapIndex = slatIndex * snapsPerSlot + localSnapIndex
      snapHeight = slatHeight / snapsPerSlot
      snapTop = slatTop + localSnapIndex * snapHeight
    }

    const time = addDurations(
      dateProfile.slotMinTime,
      multiplyDuration(snapDuration, snapIndex),
    )
    const start = dateEnv.add(cell.date, time)
    const end = dateEnv.add(start, snapDuration)

    return {
      dateProfile,
      dateSpan: {
        range: { start, end },
        allDay: false,
        ...cell.dateSpanProps,
      },
      getDayEl: () => getCellEl(this.rootEl, col),
      // the snap cell, not the whole slot, so a drag that starts from the event's center starts in
      // the snap cell under the pointer (see HitDragging's processFirstCoord)
      rect: {
        left,
        right,
        top: snapTop,
        bottom: snapTop + snapHeight,
      },
      layer: 0,
    }
  }
}

TimeGridCols.addPropsEquality({
  style: isPropsEqualShallow,
})

// Utils
// -------------------------------------------------------------------------------------------------

function processSlotOptions(
  slotDuration: Duration,
  snapDurationOverride: Duration | null,
  slotMinTime: Duration,
  slotMaxTime: Duration,
  slatCnt: number,
) {
  const snapDuration = snapDurationOverride || slotDuration
  const snapsPerSlot = wholeDivideDurations(slotDuration, snapDuration)

  if (snapsPerSlot !== null) {
    return { snapDuration, snapsPerSlot, slotsPerSnap: 1 }
  }

  const slotsPerSnap = wholeDivideDurations(snapDuration, slotDuration)
  if (slotsPerSnap !== null && slotsPerSnap > 1) {
    // The last rendered slot can extend past slotMaxTime. Check the configured span, not just the row count.
    const snapCnt = wholeDivideDurations(subtractDurations(slotMaxTime, slotMinTime), snapDuration)
    if (snapCnt !== null && snapCnt > 0 && snapCnt * slotsPerSnap === slatCnt) {
      return { snapDuration, snapsPerSlot: 1, slotsPerSnap }
    }
  }

  return { snapDuration: slotDuration, snapsPerSlot: 1, slotsPerSnap: 1 }
}
