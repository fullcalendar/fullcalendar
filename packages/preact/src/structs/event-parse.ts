import { DateInput, startOfDay } from '@full-ui/headless-calendar'
import { EventRefiners, RefinedOptionsFromRefiners, RawOptionsFromRefiners } from '@fullcalendar/core/protected-api'
import { guid } from '../util/misc'
import { parseRecurring } from './recurring-event'
import { CalendarContext } from '../CalendarContext'
import { EventDef } from './event-def'
import {
  addDurationToEdge, buildEventInstanceRange, buildValidInstanceRange,
  createEventInstance, EventInstance, EventInstanceRange,
} from './event-instance'
import { EventSource } from './event-source'
import { identity, Identity, Dictionary, refineProps, GenericRefiners } from '../options'
import { EVENT_UI_REFINERS, createEventUi, EventUiInput, EventUiRefined } from '../component-util/event-ui'
import { EventDefIdMap, EventInstanceIdMap } from '../reducers/eventStore'

function refineUrl(input: string | null | undefined): string {
  return input == null ? '' : String(input)
}

export const EVENT_NON_DATE_REFINERS = {
  id: String,
  groupId: String,
  title: String,
  url: refineUrl,
  interactive: Boolean,
}

export const EVENT_DATE_REFINERS = {
  start: identity as Identity<DateInput>,
  end: identity as Identity<DateInput>,
  date: identity as Identity<DateInput>,
  allDay: Boolean,
}

const EVENT_REFINERS = { // does NOT include EVENT_UI_REFINERS
  ...EVENT_NON_DATE_REFINERS,
  ...EVENT_DATE_REFINERS,
  extendedProps: identity as Identity<Dictionary>,
}

type BuiltInEventRefiners = typeof EVENT_REFINERS

declare module '@fullcalendar/core/protected-api' {
  interface EventRefiners extends BuiltInEventRefiners {}
}

export type EventInput =
  EventUiInput &
  RawOptionsFromRefiners<Required<EventRefiners>> & // Required hack
  { [extendedProp: string]: any }

export type EventRefined =
  EventUiRefined &
  RefinedOptionsFromRefiners<Required<EventRefiners>> // Required hack

export interface EventTuple { // TODO: not an array-style tuple!
  def: EventDef
  instance: EventInstance | null
}

export type EventInputTransformer = (input: EventInput) => EventInput
export type EventDefMemberAdder = (refined: EventRefined) => Partial<EventDef>

export function parseEvent(
  raw: EventInput,
  eventSource: EventSource<any> | null,
  context: CalendarContext,
  allowOpenRange: boolean,
  refiners = buildEventRefiners(context),
  defIdMap?: EventDefIdMap,
  instanceIdMap?: EventInstanceIdMap,
): EventTuple | null {
  let { refined, extra } = refineEventDef(raw, context, refiners)

  let defaultAllDay = computeIsDefaultAllDay(eventSource, context)
  let recurringRes = parseRecurring(
    refined,
    defaultAllDay,
    context.dateEnv,
    context.pluginHooks.recurringTypes,
  )

  if (recurringRes) {
    let def = parseEventDef(
      refined,
      extra,
      eventSource ? eventSource.sourceId : '',
      recurringRes.allDay,
      Boolean(recurringRes.duration),
      context,
      defIdMap,
    )

    def.recurringDef = { // don't want all the props from recurringRes. TODO: more efficient way to do this
      typeId: recurringRes.typeId,
      typeData: recurringRes.typeData,
      duration: recurringRes.duration,
    }

    return { def, instance: null }
  }

  let singleRes = parseSingle(refined, defaultAllDay, context, allowOpenRange)

  if (singleRes) {
    let def = parseEventDef(refined, extra, eventSource ? eventSource.sourceId : '', singleRes.allDay, singleRes.hasEnd, context, defIdMap)
    let instance = createEventInstance(def.defId, singleRes.range)

    if (instanceIdMap && def.publicId && instanceIdMap[def.publicId]) {
      instance.instanceId = instanceIdMap[def.publicId]
    }

    return { def, instance }
  }

  return null
}

export function refineEventDef(raw: EventInput, context: CalendarContext, refiners = buildEventRefiners(context)): {
  refined: RefinedOptionsFromRefiners<GenericRefiners>,
  extra: Dictionary,
} {
  return refineProps(raw, refiners)
}

export function buildEventRefiners(context: CalendarContext): GenericRefiners {
  return { ...EVENT_UI_REFINERS, ...EVENT_REFINERS, ...context.pluginHooks.eventRefiners }
}

/*
Will NOT populate extendedProps with the leftover properties.
Will NOT populate date-related props.
*/
export function parseEventDef(
  refined: EventRefined,
  extra: Dictionary,
  sourceId: string,
  allDay: boolean,
  hasEnd: boolean,
  context: CalendarContext,
  defIdMap?: EventDefIdMap,
): EventDef {
  let def: EventDef = {
    title: refined.title || '',
    groupId: refined.groupId || '',
    publicId: refined.id || '',
    url: refined.url || '',
    recurringDef: null,
    defId: ((defIdMap && refined.id) ? defIdMap[refined.id] : '') || guid(),
    sourceId,
    allDay,
    hasEnd,
    interactive: refined.interactive,
    ui: createEventUi(refined, context),
    extendedProps: {
      ...(refined.extendedProps || {}),
      ...extra,
    },
  }

  for (let memberAdder of context.pluginHooks.eventDefMemberAdders) {
    Object.assign(def, memberAdder(refined))
  }

  // help out EventImpl from having user modify props
  Object.freeze(def.ui.className) // might be simple string, but freeze still works
  Object.freeze(def.extendedProps)

  return def
}

function parseSingle(refined: EventRefined, defaultAllDay: boolean | null, context: CalendarContext, allowOpenRange?: boolean) {
  let { allDay } = refined
  let startMeta
  let startMarker = null
  let hasEnd = false
  let endMeta
  let endMarker = null

  let startInput = refined.start != null ? refined.start : refined.date
  startMeta = context.dateEnv.createMarkerMeta(startInput)

  if (startMeta) {
    startMarker = startMeta.marker
  } else if (!allowOpenRange) {
    return null
  }

  if (refined.end != null) {
    endMeta = context.dateEnv.createMarkerMeta(refined.end)
  }

  if (allDay == null) {
    if (defaultAllDay != null) {
      allDay = defaultAllDay
    } else {
      // fall back to the date props LAST
      allDay = (!startMeta || startMeta.isTimeUnspecified) &&
        (!endMeta || endMeta.isTimeUnspecified)
    }
  }

  if (allDay && startMarker) {
    startMarker = startOfDay(startMarker)
  }

  // exact instants are stamped when the input expressed them (ISO with offset, Date,
  // epoch ms) and the marker was used as-is. allDay truncation invalidates instants.
  let startInstantMs = (!allDay && startMeta) ? startMeta.instantMs : undefined
  let range: EventInstanceRange | null = null

  if (endMeta) {
    endMarker = allDay ? startOfDay(endMeta.marker) : endMeta.marker

    if (!startMarker) { // open start (allowOpenRange)
      range = buildEventInstanceRange(startMarker, endMarker, undefined, allDay ? undefined : endMeta.instantMs)
    } else if (allDay) {
      if (endMarker > startMarker) {
        range = buildEventInstanceRange(startMarker, endMarker)
      }
    } else {
      // rejects ends invalid in real time; real ranges that a DST fall-back fold civilly
      // compresses keep their exact end, re-expressed in the start's offset reading
      range = buildValidInstanceRange(
        { marker: startMarker, instantMs: startInstantMs },
        { marker: endMarker, instantMs: endMeta.instantMs },
        context.dateEnv,
      )
    }
  }

  if (range) {
    hasEnd = true
  } else if (allowOpenRange) {
    range = buildEventInstanceRange(startMarker, null, startInstantMs)
  } else {
    hasEnd = context.options.forceEventDuration || false

    // exact starts get an exact derived end (real elapsed duration), so the end can't
    // re-resolve to the wrong side of a DST fold
    let endEdge = addDurationToEdge(
      { marker: startMarker, instantMs: startInstantMs },
      allDay ?
        context.options.defaultAllDayEventDuration :
        context.options.defaultTimedEventDuration,
      context.dateEnv,
    )

    range = buildEventInstanceRange(startMarker, endEdge.marker, startInstantMs, endEdge.instantMs)
  }

  return { allDay, hasEnd, range }
}

function computeIsDefaultAllDay(eventSource: EventSource<any> | null, context: CalendarContext): boolean | null {
  let res = null

  if (eventSource) {
    res = eventSource.defaultAllDay
  }

  if (res == null) {
    res = context.options.defaultAllDay
  }

  return res
}
