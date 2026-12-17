import { Calendar } from 'fullcalendar/public-components'
import { CalendarApi, CalendarOptions, PluginInput } from 'fullcalendar/public-api'

export class FullCalendarElement extends HTMLElement {
  _calendar: Calendar | null = null
  _options: CalendarOptions | null = null
  _forcedPlugins: PluginInput[] | null = null

  constructor() {
    super()
    this.attachShadow({ mode: 'open' })

    if ((globalThis as any).__applyFullCalendarStyles) {
      (globalThis as any).__applyFullCalendarStyles(this.shadowRoot)
    } else {
      throw new Error('FullCalendar styles for Shadow DOM must be included via .styles.js')
    }
  }

  connectedCallback() {
    if (!this._calendar && this._options) {
      this._renderCalendar(this._options)
    }
  }

  disconnectedCallback() {
    this._destroyCalendar()
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
    if (name === 'options') {
      this.options = newVal ? JSON.parse(newVal) : null
    }
  }

  get options(): CalendarOptions {
    return this._options
  }

  set options(options: CalendarOptions | null) {
    this._options = options
    if (!options) {
      this._destroyCalendar()
    } else if (this.isConnected) {
      this._renderCalendar(options)
    }
  }

  getApi(): CalendarApi | null {
    return this._calendar
  }

  // Keep the caller's options separate so reconnecting doesn't add the bundled plugins twice.
  private _renderCalendar(options: CalendarOptions) {
    if (this._forcedPlugins) {
      options = {
        ...options,
        plugins: [...this._forcedPlugins, ...(options.plugins || [])],
      }
    }
    if (this._calendar) {
      this._calendar.resetOptions(options)
    } else {
      const calendarEl = document.createElement('div')
      const calendar = new Calendar(calendarEl, options)
      this.shadowRoot.appendChild(calendarEl)
      this._calendar = calendar
      try {
        calendar.render()
      } catch (error) {
        // A render hook may already have moved the element and created a new calendar.
        if (this._calendar === calendar) {
          this._destroyCalendar()
        }
        throw error
      }
    }
  }

  private _destroyCalendar() {
    const calendar = this._calendar
    if (calendar) {
      try {
        calendar.destroy()
      } finally {
        this._calendar = null
        calendar.el.remove()
      }
    }
  }

  static get observedAttributes() {
    return ['options']
  }
}
