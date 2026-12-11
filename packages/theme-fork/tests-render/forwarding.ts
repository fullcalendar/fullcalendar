/*
That an app's own options reach the calendar through a React, Preact or vanilla fork, as they would
through <FullCalendar> (FORK-CLI.md section 2, "It's a pass-through"): its content replaces the
theme's, its button replaces the theme's button, its options for a view join the theme's for that view.
Run on the run's first theme, Classic, with `--styling css`.
Vue's and Angular's slots and templates have their own checks in their test files.
*/
import { expect } from 'vitest'
import { type Framework, type RenderCase, getRenderCases } from './matrix.ts'
import { OPTIONS, SIZE, getImportedForkStyles, interact, partsPlugin, queryParts, renderAndRead } from './lib.ts'

export function forwardingCase(framework: Framework): RenderCase {
  return getRenderCases(SIZE).find((renderCase) => renderCase.framework === framework && renderCase.kind === 'full' && renderCase.styling === 'css')!
}

const html = (className: string) => () => ({ html: `<i class="${className}"></i>` })

/*
Renders the fork twice with the app's options, which `mount` passes as props (or as the vanilla
calendar's options): a resource timeline, and a month with its "+more" popover open
*/
export async function checkForwarding(
  framework: Framework,
  viewPlugins: object[],
  mount: (props: Record<string, unknown>) => (el: HTMLElement) => (() => void) | Promise<() => void>,
  whileRendered: () => void = () => {}, // more checks, while the timeline is rendered
) {
  const renderCase = forwardingCase(framework)
  const props = {
    ...OPTIONS,
    plugins: [partsPlugin, ...viewPlugins],
    ...(framework === 'vanilla' ? {} : { id: 'app-calendar' }), // a component's prop, for React 17's DOM ids
    resourceExpanderContent: html('app-expander'),
    popoverCloseContent: html('app-close'),
    buttons: { prev: { iconContent: html('app-icon') } },
    eventClass: 'app-event',
    views: { timeline: { resourceCellClass: 'app-view-resource-cell' } },
  }

  await renderAndRead(
    await getImportedForkStyles(renderCase),
    mount({ ...props, initialView: 'resourceTimelineWeek' }),
    `${framework}-app-options`,
    (root) => {
      const expanders = queryParts(root, 'resourceExpander')
      expect(expanders.length).toBeGreaterThan(0)
      for (const expander of expanders) {
        expect(getContentClassNames(expander), 'the app\'s expander alone').toEqual(['app-expander'])
      }
      // the app's prev button, and the theme's icons for the others
      expect(queryParts(root, 'button')[1].querySelector('.app-icon')).not.toBe(null)
      expect(root.querySelectorAll('.app-icon').length).toBe(1)
      expect(root.querySelectorAll('button svg').length).toBe(3)
      expect(root.querySelectorAll('.app-event').length).toBeGreaterThan(0)
      // the app's options for the timeline views join the theme's
      expect(root.querySelectorAll('.app-view-resource-cell').length).toBeGreaterThan(0)
      expect(root.querySelectorAll('.fc-classic-px-0\\.5').length, 'the theme\'s rowEventTimeClass').toBeGreaterThan(0)
      whileRendered()
    },
  )

  await renderAndRead(
    await getImportedForkStyles(renderCase),
    mount({ ...props, initialView: 'dayGridMonth' }),
    `${framework}-app-popover`,
    async (root) => {
      await interact(root)
      const close = queryParts(document.body, 'popoverClose')[0]
      expect(getContentClassNames(close), 'the app\'s close icon alone').toEqual(['app-close'])
    },
  )
}

/*
The classes of the elements in a part's content, without the classless element core wraps `{ html }`
content in
*/
export function getContentClassNames(el: Element): string[] {
  return [...el.querySelectorAll('*')].map((child) => child.getAttribute('class') || '').filter(Boolean)
}
