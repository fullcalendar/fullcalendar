import { CssDimValue } from '../../scrollgrid/util'
import { joinClassNames } from '../../util/html'
import { afterSize, watchHeight } from '../../component-util/resize-observer'
import { buildNavLinkAttrs } from '../../common/nav-link'
import { DateComponent } from '../../component/DateComponent'
import { DateFormatter, DateRange, joinDateTimeFormatParts } from '@full-ui/headless-calendar'
import { DayTableCell } from '../../daygrid/DayTableModel'
import { generateClassName } from '../../content-inject/ContentContainer'
import { memoize } from '../../util/memoize'
import { RefMap } from '../../util/RefMap'
import { setRef } from '../../vdom-util'
import { Ruler } from '../../scrollgrid/Ruler'
import { ViewProps } from '../../component-util/View'
import classNames from '../../styles.module.css'
import { createRef, type Ref } from 'react'
import { buildDateRowConfig } from '../../daygrid/header-tier'
import { buildDayTableModel, createDayHeaderFormatter, dayMicroWidth } from '../../daygrid/components/util'
import { DayGridRows } from '../../daygrid/components/DayGridRows'
import { DayTableSlicer } from '../../daygrid/DayTableSlicer'
import { DayGridHeaderRow } from '../../daygrid/components/DayGridHeaderRow'
import { computeViewBorderless } from '../../util/misc'
import { SingleMonthInfo, SingleMonthHeaderInfo } from '../structs'
import { DayGridLayoutPrint } from '../../daygrid/components/DayGridLayoutPrint'

export interface SingleMonthHeights {
  titleHeight: number
  tableHeaderHeight: number
  rowHeightMap: Map<string, number>
  cellRows: DayTableCell[][] // HACK. not dimension-related
}

export interface SingleMonthProps extends ViewProps {
  todayRange: DateRange
  isoDateStr?: string
  titleFormat: DateFormatter
  width?: CssDimValue
  colCount?: number // # of MONTHS, not day columns
  isFirst: boolean
  isLast: boolean
  hasLateralSiblings: boolean // TODO: use lower-level indicator instead of referencing siblings
  heightsRef?: Ref<SingleMonthHeights>
}

interface SingleMonthState {
  gridWidth?: number
  titleHeight?: number
  tableHeaderHeight?: number
}

export class SingleMonth extends DateComponent<SingleMonthProps, SingleMonthState> {
  state = {} as SingleMonthState

  // memo
  private buildDayTableModel = memoize(buildDayTableModel)
  private createDayHeaderFormatter = memoize(createDayHeaderFormatter)
  private buildDateRowConfig = memoize(buildDateRowConfig)

  // ref
  private titleElRef = createRef<HTMLDivElement>()
  private rowHeightRefMap = new RefMap<string, number>(() => {
    afterSize(this.handleHeights)
  })

  // internal
  private _isUnmounting: boolean
  private slicer = new DayTableSlicer()
  private rootEl?: HTMLElement
  private renderProps?: SingleMonthInfo

  private get titleId() {
    return this.context.baseId + 'month-' + this.props.isoDateStr
  }
  private disconnectTitleHeight?: () => void
  private disconnectTableHeaderHeight?: () => void
  private cellRows: DayTableCell[][]

  render() {
    const { props, state, context } = this
    const { dateProfile, forPrint } = props
    const { options, dateEnv } = context
    const { borderlessX, borderlessTop, borderlessBottom } = computeViewBorderless(options)
    const dayTableModel = this.buildDayTableModel(dateProfile, context.dateProfileGenerator, dateEnv)
    const slicedProps = this.slicer.sliceProps(props, dateProfile, options.nextDayThreshold, context, dayTableModel)

    const dayHeaderFormat = this.createDayHeaderFormatter(
      options.dayHeaderFormat,
      false, // datesRepDistinctDays
      dayTableModel.colCount,
    )
    const rowConfig = this.buildDateRowConfig(
      dayTableModel.headerDates,
      false, // datesRepDistinctDays
      dateProfile,
      props.todayRange,
      dayHeaderFormat,
      context,
    )

    this.cellRows = dayTableModel.cellRows

    const isTitleAndHeaderSticky = !forPrint && props.colCount === 1

    // an explicit dayMaxEvents/dayMaxEventRows of false or a number lets a month grow with its events,
    // like dayGridMonth, instead of keeping its aspect ratio and hiding what doesn't fit behind +more links
    const { dayMaxEvents, dayMaxEventRows } = options
    const isExpanding = !forPrint &&
      dayMaxEvents !== true && dayMaxEventRows !== true &&
      (dayMaxEvents != null || dayMaxEventRows != null)
    const isAspectRatio = !isExpanding && (!forPrint || props.hasLateralSiblings)

    const cellColCnt = dayTableModel.cellRows[0].length
    const measuredColWidth = state.gridWidth != null ? state.gridWidth / cellColCnt : undefined
    const cellIsMicro = measuredColWidth != null && measuredColWidth <= dayMicroWidth
    const cellIsNarrow = cellIsMicro || (measuredColWidth != null && measuredColWidth <= options.dayNarrowWidth)

    const rowHeightGuess = state.gridWidth != null
      ? (1 / options.aspectRatio) * state.gridWidth / 6
      : undefined

    const headerStickyBottom = isTitleAndHeaderSticky
      ? rowHeightGuess
      : undefined

    const titleStickyBottom = isTitleAndHeaderSticky && rowHeightGuess != null && state.tableHeaderHeight != null
      ? rowHeightGuess + state.tableHeaderHeight + 1
      : undefined
    const businessHourSegs = slicedProps.businessHourSegs
    const dateSelectionSegs = forPrint ? [] : slicedProps.dateSelectionSegs
    const eventDrag = forPrint ? null : slicedProps.eventDrag
    const eventResize = forPrint ? null : slicedProps.eventResize
    const tableMode = forPrint && !props.hasLateralSiblings

    const hasNavLink = options.navLinks && props.colCount > 1
    const headerRenderProps: SingleMonthHeaderInfo = {
      multiMonthColumns: props.colCount || 0,
      isSticky: isTitleAndHeaderSticky,
      isNarrow: cellIsNarrow,
      hasNavLink,
    }
    const monthStartDate = props.dateProfile.currentRange.start
    const navLinkAttrs: any = hasNavLink
      ? buildNavLinkAttrs(
        context,
        monthStartDate,
        'month',
        props.isoDateStr,
      )
      : {}

    return (
      <div // TODO: move this to the parent component?
        role='listitem'
        style={{ width: props.width }}
      >
        <div
          role='table'
          aria-labelledby={this.titleId}
          data-date={props.isoDateStr}
          className={joinClassNames(
            generateClassName(options.singleMonthClass, {
              isFirst: props.isFirst,
              isLast: props.isLast,
              multiMonthColumns: props.colCount || 0,
            }),
            classNames.flexCol,
            props.hasLateralSiblings && classNames.breakInsideAvoid,
          )}
        >
          <Ruler widthRef={this.handleGridWidth} />
          <div
            id={this.titleId}
            ref={this.titleElRef}
            className={joinClassNames(
              generateClassName(options.singleMonthHeaderClass, headerRenderProps),
              isTitleAndHeaderSticky && classNames.stickyT,
              isTitleAndHeaderSticky && classNames.z3,
              classNames.flexCol,
            )}
            style={{
              // HACK to keep zIndex above table-header,
              // because in Chrome, something about position:sticky on this title div
              // causes its bottom border to no be considered part of its mass,
              // and would get overlapped and hidden by the table-header div
              marginBottom: titleStickyBottom,
            }}
          >
            <div
              {...navLinkAttrs}
              className={joinClassNames(
                generateClassName(options.singleMonthHeaderInnerClass, headerRenderProps),
                navLinkAttrs.className,
              )}
            >
              {joinDateTimeFormatParts(dateEnv.formatToParts(monthStartDate, props.titleFormat))}
            </div>
          </div>
          {tableMode ? (
            <DayGridLayoutPrint
              dateProfile={props.dateProfile}
              todayRange={props.todayRange}
              cellRows={dayTableModel.cellRows}
              headerTiers={[rowConfig]}
              showHeader
              headerElRef={this.handleTableHeaderEl}
              fgEventSegs={slicedProps.fgEventSegs}
              bgEventSegs={slicedProps.bgEventSegs}
              businessHourSegs={businessHourSegs}
              eventSelection={slicedProps.eventSelection}
              dayMaxEventRows
              borderlessX={borderlessX}
              borderlessTop={borderlessTop}
              borderlessBottom={borderlessBottom}
              multiMonthColumns={props.colCount || 0}
              visibleWidth={state.gridWidth}
              cellIsNarrow={cellIsNarrow}
              cellIsMicro={cellIsMicro}
              rowHeightRefMap={this.rowHeightRefMap}
              style={{
                marginTop: titleStickyBottom != null ? -titleStickyBottom : undefined,
              }}
            />
          ) : (
            <div // the daygrid table
              className={joinClassNames(
                generateClassName(options.tableClass, {
                  borderlessX,
                  borderlessTop,
                  borderlessBottom,
                  multiMonthColumns: props.colCount || 0,
                }),
                classNames.flexCol,
              )}
              style={{
                marginTop: titleStickyBottom != null ? -titleStickyBottom : undefined,
              }}
            >
              <div
                ref={this.handleTableHeaderEl}
                className={joinClassNames(
                  generateClassName(options.tableHeaderClass, {
                    isSticky: isTitleAndHeaderSticky,
                    borderlessX,
                    borderlessTop,
                    borderlessBottom,
                    multiMonthColumns: props.colCount || 0,
                  }),
                  classNames.flexCol,
                  isTitleAndHeaderSticky && classNames.sticky,
                  isTitleAndHeaderSticky && classNames.z2,
                )}
                style={{
                  top: isTitleAndHeaderSticky ? state.titleHeight : 0,
                  marginBottom: headerStickyBottom,
                }}
              >
                <DayGridHeaderRow
                  {...rowConfig}
                  role='row'
                  borderBottom={false}
                  cellIsNarrow={cellIsNarrow}
                  cellIsMicro={cellIsMicro}
                  rowLevel={0}
                />
                <div
                  className={generateClassName(options.dayHeaderDividerClass, {
                    isSticky: isTitleAndHeaderSticky,
                    multiMonthColumns: props.colCount || 0,
                    options: { allDaySlot: Boolean(options.allDaySlot) },
                  })}
                />
              </div>
              <div
                className={joinClassNames(
                  generateClassName(options.tableBodyClass, {
                    borderlessX,
                    borderlessTop,
                    borderlessBottom,
                    multiMonthColumns: props.colCount || 0,
                  }),
                  classNames.flexCol,
                  isAspectRatio && classNames.rel,
                  isTitleAndHeaderSticky && classNames.z1,
                )}
                style={{
                  marginTop: headerStickyBottom != null ? -headerStickyBottom : undefined,
                  aspectRatio: isAspectRatio ? String(options.aspectRatio) : undefined,
                }}
              >
                <DayGridRows
                  dateProfile={props.dateProfile}
                  todayRange={props.todayRange}
                  cellRows={dayTableModel.cellRows}
                  className={isAspectRatio ? classNames.fill : ''}
                  forPrint={forPrint && !props.hasLateralSiblings}
                  dayMaxEvents={isExpanding ? dayMaxEvents : undefined}
                  dayMaxEventRows={
                    (forPrint && props.hasLateralSiblings)
                      ? 1 // for side-by-side multimonths, limit to one row
                      : isExpanding
                        ? dayMaxEventRows // the given limit, or none, with rows that grow
                        : true // otherwise, always do +more link, never expand rows
                  }

                  // content
                  fgEventSegs={slicedProps.fgEventSegs}
                  bgEventSegs={slicedProps.bgEventSegs}
                  businessHourSegs={businessHourSegs}
                  dateSelectionSegs={dateSelectionSegs}
                  eventDrag={eventDrag}
                  eventResize={eventResize}
                  eventSelection={slicedProps.eventSelection}

                  // dimensions
                  visibleWidth={state.gridWidth}
                  cellIsNarrow={cellIsNarrow}
                  cellIsMicro={cellIsMicro}
                  rowHeightRefMap={this.rowHeightRefMap}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  handleEl = (el: HTMLElement) => {
    const { options } = this.context

    if (el) {
      this.rootEl = el

      options.singleMonthDidMount?.({
        el: this.rootEl,
        ...this.renderProps!,
      })
    }
  }

  // HACK for sync access
  private tableHeaderHeight: number
  private titleHeight: number

  private handleTableHeaderEl = (el: HTMLElement | null) => {
    this.disconnectTableHeaderHeight?.()
    this.disconnectTableHeaderHeight = undefined

    if (el) {
      this.disconnectTableHeaderHeight = watchHeight(el, (height) => {
        this.setState({ tableHeaderHeight: this.tableHeaderHeight = height })
        afterSize(this.handleHeights)
      })
    }
  }

  componentDidMount(): void {
    this._isUnmounting = false
    this.disconnectTitleHeight = watchHeight(this.titleElRef.current, (height) => {
      this.setState({ titleHeight: this.titleHeight = height })
      afterSize(this.handleHeights)
    })
  }

  componentWillUnmount(): void {
    const { options } = this.context

    this._isUnmounting = true
    this.disconnectTitleHeight()

    options.singleMonthWillUnmount?.({
      el: this.rootEl,
      ...this.renderProps!,
    })
  }

  private handleGridWidth = (gridWidth: number) => {
    if (this._isUnmounting) return
    this.setState({ gridWidth })
  }

  private handleHeights = () => {
    if (this._isUnmounting) return
    setRef(this.props.heightsRef, {
      titleHeight: this.titleHeight,
      tableHeaderHeight: this.tableHeaderHeight,
      rowHeightMap: this.rowHeightRefMap.current,
      cellRows: this.cellRows,
    })
  }
}
