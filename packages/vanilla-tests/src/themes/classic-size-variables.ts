import { describe, expect, it, onTestFinished } from 'vitest'
import { Calendar, CalendarOptions } from 'fullcalendar'
import { initCalendar } from '../lib/calendar'
import { DayGridModel } from '../lib/models/day-grid'
import { queryPart, queryParts } from '../lib/models/events'
import { waitForSettle } from '../lib/settle'

/*
Classic's size and shape variables. Each defaults to Classic's look as it was before the variable, and
an app changes it by declaring it on :root in plain CSS, in any load order.
*/

function injectCss(cssText: string, isFirst = false): void {
  const styleEl = document.createElement('style')
  styleEl.textContent = cssText
  document.head.insertBefore(styleEl, isFirst ? document.head.firstChild : null)
  onTestFinished(() => {
    styleEl.remove()
  })
}

const monthOptions: CalendarOptions = {
  initialView: 'dayGridMonth',
  initialDate: '2024-05-14',
  headerToolbar: { start: 'title', end: 'today prev,next' },
  dayMaxEvents: 2,
  events: [
    { id: 'bar', title: 'Bar', start: '2024-05-14', end: '2024-05-16' },
    { id: 'dot', title: 'Dot', start: '2024-05-21T10:00:00' },
    { title: 'More 1', start: '2024-05-22' },
    { title: 'More 2', start: '2024-05-22' },
    { title: 'More 3', start: '2024-05-22' },
  ],
}

async function render(options: CalendarOptions): Promise<Calendar> {
  const calendar = initCalendar(options)
  await waitForSettle()
  return calendar
}

function getPart(part: string) {
  return (calendar: Calendar) => queryPart(calendar.el, part)!
}

// the header toolbar's end section is 'today prev,next'
function getButton(index: number) {
  return (calendar: Calendar) => queryParts(calendar.el, 'button')[index]
}

function getRowEvent(calendar: Calendar): HTMLElement {
  return queryPart(calendar.el, 'rowEvent')!
}

type Case = [
  variable: string,
  value: string,
  getEl: (calendar: Calendar) => HTMLElement | Promise<HTMLElement>,
  property: keyof CSSStyleDeclaration,
  defaultValue: string,
  overriddenValue: string,
]

// one render each
const SCENARIOS: { options: CalendarOptions, cases: Case[] }[] = [
  {
    options: monthOptions,
    cases: [
      ['toolbar-title-font-size', '30px', getPart('toolbarTitle'), 'fontSize', '24px', '30px'],
      ['toolbar-title-font-weight', '500', getPart('toolbarTitle'), 'fontWeight', '700', '500'],
      ['toolbar-padding', '6px', getPart('toolbar'), 'paddingTop', '0px', '6px'],
      ['toolbar-gap', '4px', getPart('toolbar'), 'columnGap', '12px', '4px'],
      ['toolbar-view-gap', '8px', (calendar) => calendar.el, 'rowGap', '20px', '8px'],
      ['button-font-size', '16px', getButton(0), 'fontSize', '14px', '16px'],
      ['button-padding', '8px 20px', getButton(0), 'paddingLeft', '12px', '20px'],
      ['icon-button-padding', '8px 3px', getButton(1), 'paddingLeft', '10px', '3px'],
      ['button-radius', '8px', getButton(0), 'borderTopLeftRadius', '4px', '8px'],
      ['view-radius', '6px', getPart('view'), 'borderBottomLeftRadius', '0px', '6px'],
      ['border-style', 'dashed', getPart('view'), 'borderTopStyle', 'solid', 'dashed'],
      ['day-header-font-size', '16px', getPart('dayHeaderInner'), 'fontSize', '14px', '16px'],
      ['day-number-font-size', '18px', getPart('dayCellTopInner'), 'fontSize', '14px', '18px'],
      ['day-number-padding', '8px', getPart('dayCellTopInner'), 'paddingTop', '4px', '8px'],
      ['event-font-size', '13px', getPart('rowEventInner'), 'fontSize', '12px', '13px'],
      ['block-event-title-font-weight', '600', (calendar) => queryPart(getRowEvent(calendar), 'blockEventTitle')!, 'fontWeight', '400', '600'],
      ['event-radius', '0px', getRowEvent, 'borderTopLeftRadius', '4px', '0px'],
      ['event-padding', '3px', getPart('rowEventInner'), 'paddingTop', '1px', '3px'],
      ['event-margin-inline', '5px', getRowEvent, 'marginLeft', '2px', '5px'],
      ['event-margin-bottom', '4px', getRowEvent, 'marginBottom', '1px', '4px'],
      ['more-link-font-size', '10px', getPart('rowMoreLinkInner'), 'fontSize', '12px', '10px'],
      ['small-dot-width', '12px', getPart('listItemEventBefore'), 'borderTopWidth', '4px', '6px'],
    ],
  },
  {
    options: { ...monthOptions, borderlessX: true },
    cases: [
      ['toolbar-borderless-padding', '0 20px', getPart('toolbar'), 'paddingLeft', '12px', '20px'],
    ],
  },
  {
    options: { ...monthOptions, initialDate: undefined }, // the today button is disabled
    cases: [
      ['button-disabled-opacity', '0.4', getButton(0), 'opacity', '0.65', '0.4'],
    ],
  },
  {
    options: { initialView: 'timeGridWeek', nowIndicator: true, scrollTime: '00:00' },
    cases: [
      ['slot-header-font-size', '11px', getPart('slotHeaderInner'), 'fontSize', '14px', '11px'],
      ['now-line-width', '3px', getPart('nowIndicatorLine'), 'borderTopWidth', '1px', '3px'],
    ],
  },
  {
    options: { ...monthOptions, initialView: 'listMonth' },
    cases: [
      ['large-dot-width', '14px', getPart('listItemEventBefore'), 'borderTopWidth', '5px', '7px'],
    ],
  },
  {
    options: monthOptions,
    cases: [
      ['popover-radius', '6px', openPopover, 'borderTopLeftRadius', '0px', '6px'],
      ['popover-shadow', 'none', openPopover, 'boxShadow', 'rgba(0, 0, 0, 0.1) 0px 4px 6px -1px, rgba(0, 0, 0, 0.1) 0px 2px 4px -2px', 'none'],
    ],
  },
]

// in the first scenario: one part for each line-height ratio
const LINE_HEIGHTS: [part: string, lineHeight: string][] = [
  ['toolbarTitle', '32px'],
  ['dayHeaderInner', '20px'],
  ['rowEventInner', '16px'],
]

async function openPopover(calendar: Calendar): Promise<HTMLElement> {
  return queryPart(document, 'popover') || new DayGridModel(calendar.el).openMorePopover('2024-05-22')
}

describe('Classic theme size variables', () => {
  it('default to the old look', async () => {
    for (const { options, cases } of SCENARIOS) {
      const calendar = await render(options)

      for (const [variable, , getEl, property, defaultValue] of cases) {
        expect.soft(getComputedStyle(await getEl(calendar))[property], variable).toBe(defaultValue)
      }

      // the variable font sizes keep the line heights of the Tailwind sizes they replaced
      if (cases === SCENARIOS[0].cases) {
        for (const [part, lineHeight] of LINE_HEIGHTS) {
          expect.soft(getComputedStyle(queryPart(calendar.el, part)!).lineHeight, part).toBe(lineHeight)
        }
      }

      calendar.destroy()
    }
  })

  it('apply when set on :root, even before the theme\'s CSS loads', async () => {
    const declarations = SCENARIOS
      .flatMap(({ cases }) => cases)
      .map(([variable, value]) => `--fc-classic-${variable}: ${value};`)
    injectCss(`:root { ${declarations.join(' ')} }`, true)

    for (const { options, cases } of SCENARIOS) {
      const calendar = await render(options)

      for (const [variable, , getEl, property, , overriddenValue] of cases) {
        expect.soft(getComputedStyle(await getEl(calendar))[property], variable).toBe(overriddenValue)
      }

      calendar.destroy()
    }
  })

  it('keeps the block event title\'s weight inherited from the event while the variable is unset', async () => {
    injectCss('.heavy-event { font-weight: 600 }')
    const calendar = await render({ ...monthOptions, eventClass: 'heavy-event' })
    const titleEl = queryPart(getRowEvent(calendar), 'blockEventTitle')!
    expect(getComputedStyle(titleEl).fontWeight).toBe('600')
  })
})
