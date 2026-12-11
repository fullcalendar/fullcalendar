import { DayHeaderInfo } from '../../render-hook-misc'
import { computeMajorUnit } from '../../DateProfileGenerator'
import { createFormatter } from '../../datelib/formatting'
import { DateEnv, DateFormatter, DateMarker } from '@full-ui/headless-calendar'
import { DateProfile, DateProfileGenerator } from '../../DateProfileGenerator'
import { DaySeriesModel } from '../../common/DaySeriesModel'
import { DayTableCell, DayTableModel } from '../DayTableModel'
import type { ReactNode } from 'react'

export function renderInner(renderProps: DayHeaderInfo): ReactNode {
  return renderProps.text
}

export function buildDayTableModel(
  dateProfile: DateProfile,
  dateProfileGenerator: DateProfileGenerator,
  dateEnv: DateEnv,
) {
  const daySeries = new DaySeriesModel(dateProfile.renderRange, dateProfileGenerator)
  const breakOnWeeks = /year|month|week/.test(dateProfile.currentRangeUnit)
  const majorUnit = !breakOnWeeks && computeMajorUnit(dateProfile, dateEnv)

  // Exclude 'day': when cells are themselves days, all would match and the boundary
  // distinction is meaningless (unlike timeline slots which can be sub-day).
  return new DayTableModel(
    daySeries,
    breakOnWeeks,
    dateEnv,
    majorUnit !== 'day' ? majorUnit : undefined,
    dateProfile.activeRange,
  )
}

export function computeColWidth(colCount: number, colMinWidth: number, viewportWidth: number | undefined): [
  canvasWidth: number | undefined, // does NOT include scrollbar gutter
  appliedColWidth: number | undefined,
] {
  if (viewportWidth == null) {
    return [undefined, undefined]
  }

  const colTempWidth = viewportWidth / colCount

  if (colTempWidth < colMinWidth) {
    return [colMinWidth * colCount, colMinWidth]
  }

  return [viewportWidth, undefined]
}

// Positioning
// -------------------------------------------------------------------------------------------------

/*
TODO: handle hidden-days better. If current day is hidden day, scrolls to way bottom
*/
export function computeTopFromDate(
  date: DateMarker,
  cellRows: DayTableCell[][],
  rowHeightMap: Map<string, number>,
): number | undefined {
  let top = 0

  for (const cells of cellRows) {
    const key = cells[0].key
    const start = cells[0].date
    const end = cells[cells.length - 1].date // inclusive end

    if (date >= start && date <= end) {
      return top
    }

    const rowHeight = rowHeightMap.get(key)

    if (rowHeight == null) {
      return // denote unknown
    }

    top += rowHeight
  }

  return top
}

export function computeColFromPosition(
  positionLeft: number,
  elWidth: number,
  colWidth: number | undefined,
  colCount: number,
  isRtl: boolean,
): {
  col: number,
  left: number,
  right: number,
} {
  const realColWidth = colWidth != null ? colWidth : elWidth / colCount
  const colFromLeft = Math.floor(positionLeft / realColWidth)
  const col = isRtl ? (colCount - colFromLeft - 1) : colFromLeft
  const left = colFromLeft * realColWidth
  const right = left + realColWidth

  return { col, left, right }
}

export function computeRowFromPosition(
  positionTop: number,
  cellRows: DayTableCell[][],
  rowHeightMap: Map<string, number>,
): {
  row: number,
  top: number,
  bottom: number,
} {
  let row = 0
  let top = 0
  let bottom = 0

  for (const cells of cellRows) {
    const key = cells[0].key

    top = bottom
    bottom = top + rowHeightMap.get(key)

    if (positionTop < bottom) {
      break
    }

    row++
  }

  return { row, top, bottom }
}

// Hit Element
// -------------------------------------------------------------------------------------------------

export function getRowEl(rootEl: HTMLElement, row: number): HTMLElement {
  return rootEl.querySelectorAll('[role=row]')[row] as HTMLElement
}

export function getCellEl(rowEl: HTMLElement, col: number): HTMLElement {
  return rowEl.querySelectorAll('[role=cell]')[col] as HTMLElement
}

// Header Formatting
// -------------------------------------------------------------------------------------------------

export const dayMicroWidth = 60

export const dayHeaderMicroFormat = createFormatter({
  weekday: 'narrow'
})

export const datedDayHeaderMicroFormat = createFormatter({
  weekday: 'narrow',
  day: 'numeric',
  weekdayJustify: 'start',
  omitCommas: true,
  omitTrailing: true,
})

export function createDayHeaderFormatter(
  explicitFormat: DateFormatter,
  datesRepDistinctDays: boolean,
  dateCnt: number,
): DateFormatter {
  return explicitFormat || computeFallbackHeaderFormat(datesRepDistinctDays, dateCnt)
}

// Computes a default column header formatting string if `colFormat` is not explicitly defined
function computeFallbackHeaderFormat(datesRepDistinctDays: boolean, dayCnt: number): DateFormatter {
  // if more than one week row, or if there are a lot of columns with not much space,
  // put just the day numbers will be in each cell
  if (!datesRepDistinctDays) {
    return createFormatter({ weekday: 'short' }) // "Sat"
  }

  if (dayCnt > 1) {
    return createFormatter({ // "Sat 11"
      weekday: 'short',
      weekdayJustify: 'start',
      day: 'numeric',
      omitCommas: true,
      omitTrailing: true,
    })
  }

  return createFormatter({ // "Saturday 11"
    weekday: 'long',
    weekdayJustify: 'start',
    day: 'numeric',
    omitCommas: true,
    omitTrailing: true,
  })
}
