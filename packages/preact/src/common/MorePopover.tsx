import { DateComponent } from '../component/DateComponent'
import { DateRange, DateMarker, formatDayString, joinDateTimeFormatParts } from '@full-ui/headless-calendar'
import { DateProfile } from '../DateProfileGenerator'
import { Hit } from '../interactions/hit'
import { Dictionary } from '../options'
import { type ReactNode, createRef } from 'react'
import { createPortal } from 'react-dom'
import { getDateMeta } from '../component-util/date-rendering'
import { memoize } from '../util/memoize'
import { generateClassName } from '../content-inject/ContentContainer'
import { ContentContainer } from '../content-inject/ContentContainer'
import { DayCellInfo, DayHeaderInfo } from '../api/structs'
import classNames from '../styles.module.css'
import { ROW_BORDER_WIDTH } from '../util/dimensions'
import { joinClassNames } from '../util/html'
import { applyStyle, computeElIsRtl, getAppendableRoot } from '../util/dom-manip'
import { createAriaClickAttrs } from '../util/dom-event'
import { computeClippedClientRect } from '../util/dom-geom'
import { findDayNumberText, findMonthText, findWeekdayText } from '../util/date-format'

export interface MorePopoverProps {
  id: string
  titleId: string
  startDate: DateMarker
  endDate: DateMarker
  dateProfile: DateProfile
  alignEl: HTMLElement
  alignParentTop?: string
  forceTimed?: boolean
  todayRange: DateRange
  dateSpanProps: Dictionary
  renderProps?: Dictionary // so can include a resource
  children: ReactNode
  onClose?: () => void
}

const SPACE_FROM_VIEWPORT = 10

export class MorePopover extends DateComponent<MorePopoverProps> {
  // memo
  private getDateMeta = memoize(getDateMeta)

  // ref
  private rootEl: HTMLElement
  private insideMouseDowns = new WeakSet<MouseEvent>()
  private closeRef = createRef<HTMLDivElement>()
  private focusStartRef = createRef<HTMLDivElement>()
  private focusEndRef = createRef<HTMLDivElement>()

  // internal
  private zIndexClassName: string // the classes the z-index was decided for

  render() {
    let { props, context } = this
    let { options, dateEnv, viewApi } = context
    let { startDate, todayRange, dateProfile } = props
    let dateMeta = this.getDateMeta(startDate, dateEnv, dateProfile, todayRange)
    let textParts = dateEnv.formatToParts(startDate, options.popoverFormat)
    let text = joinDateTimeFormatParts(textParts)

    const dayHeaderRenderProps: DayHeaderInfo = {
      ...props.renderProps, // first, so built-in props take precedence
      ...dateMeta,
      isMajor: false,
      isNarrow: false,
      isSticky: false,
      inPopover: true,
      level: 0,
      hasNavLink: false,
      text,
      textParts,
      get weekdayText() { return findWeekdayText(textParts) },
      get dayNumberText() { return findDayNumberText(textParts) },
      get monthText() { return findMonthText(textParts) },
      view: viewApi,
    }
    const dayCellRenderProps: DayCellInfo = {
      ...props.renderProps, // first, so built-in props take precedence
      ...dateMeta,
      isMajor: false,
      isNarrow: false,
      inPopover: true,
      hasNavLink: false,
      view: viewApi,
      // the popover's day cell has no label of its own
      text: '',
      textParts: [],
      weekdayText: '',
      dayNumberText: '',
      monthText: '',
      options: { businessHours: Boolean(options.businessHours) },
    }

    const fullDateStr = formatDayString(startDate)

    /*
    TODO: DRY with TimelineHeaderCell
    */
    const { dayHeaderAlign } = options
    const align =
      typeof dayHeaderAlign === 'function'
        ? dayHeaderAlign({ level: 0, inPopover: true, isNarrow: false })
        : dayHeaderAlign

    const isRtl = computeElIsRtl(props.alignEl)

    return createPortal(
      <div
        data-date={fullDateStr}
        id={props.id}
        role='dialog'
        aria-labelledby={props.titleId}
        className={joinClassNames(
          context.scopeClass,
          options.popoverClass,
          classNames.flexCol,
          classNames.abs,
          classNames.borderBoxRoot,
          classNames.internalPopover,
        )}
        style={{
          // positioning is mutated directly in updateSize, HOWEVER, we don't want popover to start
          // low on screen because might cause unnecessary scrollbars
          top: 0,
          left: 0,
        }}
        // HACK because of portal
        dir={isRtl ? 'rtl' : undefined}
        data-color-scheme={options.colorScheme || undefined}
        ref={this.handleRootEl}
      >
        <div
          tabIndex={0}
          style={{ outline: 'none' }} // TODO: className?
          ref={this.focusStartRef}
        />
        <div
          className={joinClassNames(
            generateClassName(options.dayHeaderClass, dayHeaderRenderProps),
            classNames.flexCol,
            classNames.borderlessX,
            classNames.borderlessTop,
            align === 'center' ? classNames.alignCenter :
              align === 'end' ? classNames.alignEnd :
                classNames.alignStart,
          )}
        >
          <div>{/* be similar to DayGridHeaderCell */}
            <ContentContainer
              tag="div"
              attrs={{
                id: props.titleId,
                // NOTE: more-popover never has nav-links
              }}
              generatorName="dayHeaderContent"
              renderProps={dayHeaderRenderProps}
              customGenerator={options.dayHeaderContent}
              defaultGenerator={renderText}
              classNameGenerator={options.dayHeaderInnerClass}
              didMount={options.dayHeaderDidMount}
              willUnmount={options.dayHeaderWillUnmount}
            />
          </div>
          <ContentContainer
            tag='button'
            attrs={{
              'aria-label': options.closeHint,
              ...createAriaClickAttrs(this.handleClose)
            }}
            elRef={this.closeRef}
            className={joinClassNames(
              options.popoverCloseClass,
              classNames.flexRow,
              classNames.cursorPointer,
            )}
            renderProps={{}}
            customGenerator={options.popoverCloseContent}
            generatorName='popoverCloseContent'
          />
        </div>
        <div
          className={joinClassNames(
            generateClassName(options.dayCellClass, dayCellRenderProps),
            classNames.flexCol,
            classNames.borderless,
          )}
        >
          <div
            role='list' // children are list items
            className={generateClassName(options.dayCellInnerClass, dayCellRenderProps)}
          >
            {props.children}
          </div>
        </div>
        <div
          tabIndex={0}
          style={{ outline: 'none' }} // TODO: className?
          ref={this.focusEndRef}
        />
      </div>,
      getAppendableRoot(props.alignEl) as HTMLElement,
    )
  }

  handleRootEl = (rootEl: HTMLElement | null) => {
    this.rootEl = rootEl

    if (rootEl) {
      this.context.registerInteractiveComponent(this, {
        el: rootEl,
        useEventCenter: false,
      })
    } else {
      this.context.unregisterInteractiveComponent(this)
    }
  }

  queryHit(isRtl: boolean, positionLeft: number, positionTop: number, elWidth: number, elHeight: number): Hit {
    let { rootEl, props } = this

    if (
      positionLeft >= 0 && positionLeft < elWidth &&
      positionTop >= 0 && positionTop < elHeight
    ) {
      return {
        dateProfile: props.dateProfile,
        dateSpan: {
          allDay: !props.forceTimed,
          range: {
            start: props.startDate,
            end: props.endDate,
          },
          ...props.dateSpanProps,
        },
        getDayEl: () => rootEl,
        rect: {
          left: 0,
          top: 0,
          right: elWidth,
          bottom: elHeight,
        },
        layer: 1, // important when comparing with hits from other components
      }
    }

    return null
  }

  componentDidMount() {
    this.rootEl.addEventListener('mousedown', this.handleInsideMouseDown)
    document.addEventListener('mousedown', this.handleDocumentMouseDown)
    document.addEventListener('keydown', this.handleDocumentKeyDown)

    this.focusStartRef.current.addEventListener('focus', this.handleClose)
    this.focusEndRef.current.addEventListener('focus', this.handleClose)
    this.closeRef.current.focus({ preventScroll: true })

    this.applyZIndex()
    this.updateSize()
  }

  componentDidUpdate() {
    if (this.rootEl.className !== this.zIndexClassName) {
      this.applyZIndex()
    }
  }

  componentWillUnmount() {
    this.rootEl.removeEventListener('mousedown', this.handleInsideMouseDown)
    document.removeEventListener('mousedown', this.handleDocumentMouseDown)
    document.removeEventListener('keydown', this.handleDocumentKeyDown)

    this.focusStartRef.current.removeEventListener('focus', this.handleClose)
    this.focusEndRef.current.removeEventListener('focus', this.handleClose)
  }

  // Record the event before a closed shadow root hides its target from document.
  handleInsideMouseDown = (ev: MouseEvent) => {
    this.insideMouseDowns.add(ev)
  }

  handleDocumentMouseDown = (ev: MouseEvent) => {
    if (!this.insideMouseDowns.delete(ev)) {
      this.handleClose()
    }
  }

  handleDocumentKeyDown = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') {
      this.handleClose()
    }
  }

  // for many different close techniques
  // cannot accept params because might receive a browser Event
  handleClose = () => {
    let { onClose } = this.props
    if (onClose) {
      onClose()
    }
  }

  /*
  The popover's z-index comes from popoverClass, like the rest of its look. The deprecated
  --fc-popover-z variable still works, ranked as it was when it was the only way:
  1. set on the popover itself (by popoverClass, as themes did), it wins
  2. otherwise, a z-index from popoverClass applies
  3. otherwise, the variable inherited from the page (ex: :root) applies
  4. otherwise, the old default
  Set inline, so it beats an ordinary class but not an !important one, as the variable did.
  TODO(v8): remove the variable and the default, leaving the theme's class.
  */
  private applyZIndex() {
    let { rootEl: popoverEl } = this
    this.zIndexClassName = popoverEl.className
    popoverEl.style.zIndex = '' // in case the classes changed, let it show through

    let computedStyle = window.getComputedStyle(popoverEl)
    let zVar = computedStyle.getPropertyValue('--fc-popover-z').trim()
    let parentEl = popoverEl.parentElement || (popoverEl.parentNode as ShadowRoot | null)?.host
    let inheritedZVar = parentEl ? window.getComputedStyle(parentEl).getPropertyValue('--fc-popover-z').trim() : ''

    if (zVar && zVar !== inheritedZVar) {
      popoverEl.style.zIndex = 'var(--fc-popover-z)'
    } else if (computedStyle.zIndex === 'auto') {
      popoverEl.style.zIndex = zVar ? 'var(--fc-popover-z)' : '4'
    }
  }

  private updateSize() {
    let { alignEl, alignParentTop } = this.props
    let { rootEl: popoverEl } = this

    const isRtl = computeElIsRtl(alignEl)

    // position relative to viewport
    const alignmentRect = computeClippedClientRect(alignEl)

    if (alignmentRect) {
      let popoverDims = popoverEl.getBoundingClientRect()

      // position relative to viewport
      let popoverVPTop = alignParentTop
        // HACK: subtract 1 for DayGrid, which has borders on row-bottom. Only view that uses alignParentTop
        ? alignEl.closest(alignParentTop).getBoundingClientRect().top - ROW_BORDER_WIDTH
        : alignmentRect.top
      let popoverVPLeft = isRtl ? alignmentRect.right - popoverDims.width : alignmentRect.left

      // constrain
      popoverVPTop = Math.max(popoverVPTop, SPACE_FROM_VIEWPORT)
      popoverVPLeft = Math.min(popoverVPLeft, document.documentElement.clientWidth - SPACE_FROM_VIEWPORT - popoverDims.width)
      popoverVPLeft = Math.max(popoverVPLeft, SPACE_FROM_VIEWPORT)

      const { offsetParent } = popoverEl

      // final popover position, relative to offsetParent
      let top: number
      let left: number

      // TODO: account for RTL
      if (!offsetParent || offsetParent === document.body) {
        top = popoverVPTop + window.scrollY
        left = popoverVPLeft + window.scrollX
      } else {
        const offsetParentRect = offsetParent.getBoundingClientRect()
        top = popoverVPTop - offsetParentRect.top + offsetParent.scrollTop
        left = popoverVPLeft - offsetParentRect.left + offsetParent.scrollLeft
      }

      applyStyle(popoverEl, { top, left })
    }
  }
}

// TODO: DRY
function renderText(renderProps: DayHeaderInfo): ReactNode {
  return renderProps.text
}
