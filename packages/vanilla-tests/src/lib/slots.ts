import { CalendarOptions } from 'fullcalendar'

export type FakeSlot = (renderProps: any) => string

/*
Stands in for a UI-framework connector (Vue, Angular), which renders an app's slots or templates
itself. Core hands each slot's container over through `handleCustomRendering`, for the names in
`customRenderingMetaMap`. Here a slot returns text, rendered into a `.test-slot` span, which is removed
when core deactivates the rendering, as a connector removes its own nodes.

Pass the result as calendar options. To add or remove slots later, call setOption with a new
`customRenderingMetaMap`, as the Vue connector does.
*/
export function buildSlotOptions(slots: Record<string, FakeSlot>): CalendarOptions {
  const slotEls = new Map<string, HTMLElement>()

  return {
    customRenderingMetaMap: slots,
    handleCustomRendering(customRendering) {
      const { id, isActive, containerEl, generatorMeta, renderProps } = customRendering
      let slotEl = slotEls.get(id)

      if (isActive) {
        if (!slotEl) {
          slotEl = document.createElement('span')
          slotEl.className = 'test-slot'
          slotEls.set(id, slotEl)
        }
        if (slotEl.parentNode !== containerEl) {
          containerEl.appendChild(slotEl)
        }
        slotEl.textContent = (generatorMeta as FakeSlot)(renderProps)
      } else if (slotEl) {
        slotEl.remove()
        slotEls.delete(id)
      }
    },
  }
}

export function querySlotEls(root: ParentNode): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('.test-slot'))
}
