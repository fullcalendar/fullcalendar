import { beforeAll, describe, expect, it } from 'vitest'
import { appendTestElement } from '../lib/calendar'
import { getGlobalFullCalendar, loadScript } from '../lib/global-build'

describe('web component global build with a single locale', () => {
  beforeAll(async () => {
    await loadScript(new URL('../../../web-component/dist/skeleton.styles.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/all/global.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/locales/ar/global.js', import.meta.url))
  })

  it("doesn't carry locale data in the primary bundle, except core's English", () => {
    const sharedValues = Object.values(getGlobalFullCalendar().Shared)
    const localeCodes = sharedValues
      .filter((value: any) => value && typeof value === 'object' && typeof value.code === 'string')
      .map((value: any) => value.code)

    expect(localeCodes.filter((code) => code !== 'en')).toEqual([])
  })

  it('registers the locale and renders with it', async () => {
    const el = appendTestElement(document.createElement('full-calendar')) as any
    el.options = { locale: 'ar', initialDate: '2014-05-01' }

    expect(el._calendar.getAvailableLocaleCodes()).toEqual(['en', 'ar'])

    // the global build has its own settle tracker, which waitForSettle() can't see
    await expect.poll(() => el.shadowRoot.textContent).toContain('مايو') // May
    el.remove()
  })
})
