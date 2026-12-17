import { beforeAll, describe, expect, it } from 'vitest'
import type { CalendarApi, CalendarOptions } from 'fullcalendar'
import { appendTestElement } from '../lib/calendar'
import { loadScript } from '../lib/global-build'

interface CalendarElement extends HTMLElement {
  options: CalendarOptions | null
  getApi(): CalendarApi | null
}

describe('web component', () => {
  beforeAll(async () => {
    await loadScript(new URL('../../../web-component/dist/skeleton.styles.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/themes/classic/theme.styles.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/all/global.js', import.meta.url))
    await loadScript(new URL('../../../web-component/dist/themes/classic/global.js', import.meta.url))
  })

  it('lets the app control the palette on the host across option changes and reconnects', () => {
    const el = document.createElement('full-calendar') as CalendarElement
    const background = () => getComputedStyle(el.shadowRoot!.firstElementChild!)
      .getPropertyValue('--fc-classic-background').trim()
    el.dataset.colorScheme = 'dark'
    appendTestElement(el)
    el.options = {}
    expect(background()).toBe('#030712')

    el.getApi()!.setOption('colorScheme', 'light')
    expect(el.shadowRoot!.firstElementChild!.getAttribute('data-color-scheme')).toBe('light')
    expect(el.dataset.colorScheme).toBe('dark')
    expect(background()).toBe('#030712')

    el.remove()
    document.body.appendChild(el)
    expect(el.dataset.colorScheme).toBe('dark')
    expect(background()).toBe('#030712')

    el.removeAttribute('data-color-scheme')
    el.options = { colorScheme: 'dark' }
    expect(el.getApi()!.getOption('colorScheme')).toBe('dark')
    expect(el.shadowRoot!.firstElementChild!.getAttribute('data-color-scheme')).toBe('dark')
    expect(el.hasAttribute('data-color-scheme')).toBe(false)
    expect(background()).toBe('#ffffff')

    const wrapper = appendTestElement(document.createElement('div'))
    wrapper.dataset.colorScheme = 'dark'
    wrapper.appendChild(el)
    expect(background()).toBe('#030712')
    el.dataset.colorScheme = 'light'
    expect(background()).toBe('#030712')
  })

  it('uses the latest property options before connection and after moving the element', () => {
    const el = document.createElement('full-calendar') as CalendarElement
    el.setAttribute('options', '{"weekends":true}')
    const options = { weekends: false, datesSet() {} }
    el.options = options
    expect(el.getApi()).toBeNull()

    appendTestElement(el)
    const firstApi = el.getApi()!
    expect(firstApi.getOption('weekends')).toBe(false)
    const root = el.shadowRoot!.firstElementChild!
    el.remove()
    expect(el.getApi()).toBeNull()
    expect(root.parentNode).toBeNull()

    document.body.appendChild(el)
    const api = el.getApi()!
    expect(api).not.toBe(firstApi)
    expect(api.getOption('datesSet')).toBe(options.datesSet)
    expect(api.getOption('weekends')).toBe(false)
    expect(el.options).toBe(options)
  })

  it('can retry after construction or the first render fails', () => {
    const el = appendTestElement(document.createElement('full-calendar')) as CalendarElement
    expect(() => {
      el.options = { initialView: 'unknown' }
    }).toThrow()
    expect(el.getApi()).toBeNull()

    expect(() => {
      el.options = {
        datesSet() {
          throw new Error('failed first render')
        },
      }
    }).toThrow('failed first render')
    expect(el.getApi()).toBeNull()

    let mounted = false
    el.options = {
      viewDidMount() {
        mounted = true
      },
    }
    expect(mounted).toBe(true)
    const roots = Array.from(el.shadowRoot!.children).filter((child) => child.tagName === 'DIV')
    expect(roots).toHaveLength(1)
    expect(roots[0].childElementCount).toBeGreaterThan(0)
  })

  it('keeps the API available during mount and unmount hooks', () => {
    const el = appendTestElement(document.createElement('full-calendar')) as CalendarElement
    const apis: (CalendarApi | null)[] = []
    el.options = {
      viewDidMount() {
        apis.push(el.getApi())
      },
      viewWillUnmount() {
        apis.push(el.getApi())
      },
    }
    const api = el.getApi()!
    expect(apis[0]).toBe(api)
    el.remove()
    expect(apis[1]).toBe(api)
    expect(el.getApi()).toBeNull()
  })

  it('can start, update, clear and restart from the options attribute', () => {
    const el = appendTestElement(document.createElement('full-calendar')) as CalendarElement
    el.setAttribute('options', '{"weekends":false}')
    const api = el.getApi()!
    expect(api.getOption('weekends')).toBe(false)
    el.setAttribute('options', '{"weekends":true}')
    expect(api.getOption('weekends')).toBe(true)
    el.removeAttribute('options')
    expect(el.getApi()).toBeNull()
    el.setAttribute('options', '{"weekends":false}')
    expect(el.getApi()!.getOption('weekends')).toBe(false)
  })
})
