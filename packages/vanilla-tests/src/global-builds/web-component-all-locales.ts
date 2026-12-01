import { beforeAll, describe, expect, it } from 'vitest'
import { appendTestElement } from '../lib/calendar'
import { loadScript } from '../lib/global-build'

describe('web component global build with all locales', () => {
  beforeAll(async () => {
    await loadScript(new URL('../../../web-component/dist/skeleton.styles.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/all/global.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/locales-all/global.js', import.meta.url))
  })

  it('registers every locale and renders with one', async () => {
    const el = appendTestElement(document.createElement('full-calendar')) as any
    el.options = { locale: 'es', initialDate: '2014-05-01' }
    const localeCodes = el._calendar.getAvailableLocaleCodes()

    expect(localeCodes).toContain('es')
    expect(localeCodes).toContain('fr')
    expect(localeCodes.length).toBeGreaterThan(50)

    // the global build has its own settle tracker, which waitForSettle() can't see
    await expect.poll(() => el.shadowRoot.textContent).toContain('mayo')
    el.remove()
  })
})
