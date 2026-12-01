import { beforeAll, describe, expect, it } from 'vitest'
import { getGlobalFullCalendar, loadScript } from '../lib/global-build'

describe('global build with the English locale', () => {
  beforeAll(async () => {
    await loadScript(new URL('../../node_modules/fullcalendar/all/global.js', import.meta.url))
    await loadScript(new URL('../../node_modules/fullcalendar/locales/en/global.js', import.meta.url))
  })

  it('registers English, which stays the only locale', () => {
    const FullCalendar = getGlobalFullCalendar()
    const calendar = new FullCalendar.Calendar(document.createElement('div'))

    expect(calendar.getAvailableLocaleCodes()).toEqual(['en'])
    expect(FullCalendar.globalLocales.map((locale: { code: string }) => locale.code)).toEqual(['en'])
    expect(FullCalendar.globalLocales[0].weekTextShort).toBe('W') // the full English, not the minimal fallback
  })
})
