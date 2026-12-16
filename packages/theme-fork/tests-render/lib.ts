/*
What every rendering check shares: the calendar's options, the cases of the run's size (matrix.ts),
rendering one side with only its own stylesheets, comparing the two sides' elements, and the test each
framework's file runs for each case through `describeRenderCases`, with its own way to mount the stock
theme and the fork.
*/
import { describe, expect, it } from 'vitest'
import { commands, page } from 'vitest/browser'
import { CLASSIC_SIZES_TO_PLAIN } from '../src/prepare/classic-sizes.ts'
import type { ColorScheme } from '../src/core/types.ts'
import {
  DARK_ATTR,
  DARK_CLASS,
  type Framework,
  type RenderCase,
  type RenderSize,
  getRenderCases,
  getViews,
} from './matrix.ts'
import { getStockPaletteCss, getStockThemeCss } from './stock.ts'

declare const __FORK_RENDER_SIZE__: RenderSize

export const SIZE: RenderSize = __FORK_RENDER_SIZE__

export const OPTIONS = {
  schedulerLicenseKey: 'AGPL-My-Frontend-And-Backend-Are-Open-Source',
  now: '2026-12-09T10:30:00',
  initialDate: '2026-12-09',
  headerToolbar: { start: 'prevYear,prev,next,nextYear today', center: 'title', end: 'dayGridMonth,timeGridWeek' },
  nowIndicator: true,
  weekNumbers: true,
  businessHours: true,
  height: 640,
  resources: [
    { id: 'a', title: 'Room A', group: 'East' },
    { id: 'b', title: 'Room B', group: 'East' },
    { id: 'c', title: 'Room C', group: 'West' },
  ],
  resourceGroupField: 'group',
  events: [
    { title: 'Standup', start: '2026-12-09T09:00:00', end: '2026-12-09T09:30:00', resourceId: 'a' },
    { title: 'Workshop', start: '2026-12-08', end: '2026-12-11', resourceId: 'b' },
    { title: 'Review', start: '2026-12-09T13:00:00', end: '2026-12-09T15:00:00', resourceId: 'c', url: '#review' },
    { title: 'Offsite', start: '2026-12-14', end: '2026-12-16', display: 'background', resourceId: 'a' },
    { title: 'One', start: '2026-12-17T08:00:00', resourceId: 'a' },
    { title: 'Two', start: '2026-12-17T09:00:00', resourceId: 'b' },
    { title: 'Three', start: '2026-12-17T10:00:00', resourceId: 'c' },
    { title: 'Four', start: '2026-12-17T11:00:00', resourceId: 'a' },
    { title: 'Five', start: '2026-12-17T12:00:00', resourceId: 'b' },
    // a timeline event that starts before the week and ends after it, for Monarch's arrows
    { title: 'Long', start: '2026-12-01', end: '2026-12-30', resourceId: 'c' },
  ],
  dayMaxEvents: 2,
}

// for the standard views, without the scheduler's plugins
export const STANDARD_OPTIONS = Object.fromEntries(
  Object.entries(OPTIONS).filter(([key]) => !/^(schedulerLicenseKey|resource)/.test(key)),
)

/*
Marks the parts the checks look for with a `test-part-<name>` class, as the library's own tests do
(vanilla-tests/src/lib/parts.ts). Core joins these with the theme's classes. Pass it in `plugins`.
*/
const PART_NAMES = [
  'button', 'moreLink', 'popover', 'popoverClose', 'resourceExpander', 'dayHeaderInner', 'dayCellTopInner',
  'rowEventBefore', 'rowEventAfter', 'resourceCell', 'dayHeader',
]

export const partsPlugin = {
  name: 'test-parts',
  optionDefaults: Object.fromEntries(PART_NAMES.map((name) => [`${name}Class`, `test-part-${name}`])),
}

export function queryParts(root: ParentNode, part: string): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(`.test-part-${part}`)]
}

export interface RenderedElement {
  tag: string
  part: string
  classes: string // for the messages only, not compared
  attrs: Record<string, string> // without `class` and `style`
  text: string // its own text nodes, joined
  styles: Record<string, string>[] // element, ::before, ::after
}

export interface Rendered {
  classNames: string[]
  elements: RenderedElement[]
  root: HTMLElement
}

/*
Mounts a calendar with only the given stylesheets enabled, reads every element, and takes a
screenshot for people to look at. `mount` renders into the element it's given and returns how to unmount. Elements a
framework adds around content it renders itself are left out: Angular's component hosts and
the boxless `display: contents` wrappers Angular renders templates into.
*/
export async function renderAndRead(
  stylesheets: StyleToggle,
  mount: (el: HTMLElement) => (() => void) | Promise<() => void>,
  name: string,
  read?: (root: HTMLElement) => void | Promise<void>,
): Promise<Rendered> {
  stylesheets.enable()
  const el = document.createElement('div')
  el.style.width = '900px'
  // the font the calendar and its popovers inherit, the same for both sides, whatever the page's
  document.body.style.fontFamily = 'sans-serif'
  document.body.appendChild(el)
  let unmount: (() => void) | undefined
  try {
    unmount = await mount(el)
    await settle()
    if (read) {
      await read(el)
      await settle()
    }
    const result = readRendered(el)
    // after reading: a screenshot of an element taller than the viewport resizes the viewport while
    // it's taken, and the calendar lays itself out again
    if (SIZE !== 'smoke') {
      await page.screenshot({ element: el, path: `./.screenshots/${name}.png` })
    }
    return result
  } finally {
    // so a failure leaves nothing behind for the next test
    unmount?.()
    el.remove()
    document.body.style.fontFamily = ''
    stylesheets.disable()
  }
}

function readRendered(el: HTMLElement): Rendered {
  // with the popovers, which render into <body>
  const popovers = queryParts(document.body, 'popover').filter((popover) => !el.contains(popover))
  const all = [el, ...el.querySelectorAll('*'), ...popovers.flatMap((popover) => [popover, ...popover.querySelectorAll('*')])]
    .filter((child) => !isFrameworkWrapper(child))
  return {
    root: el,
    classNames: all.flatMap((child) => [...child.classList]),
    elements: all.map((child) => ({
      tag: child.tagName.toLowerCase(),
      part: [...child.classList].find((name) => name.startsWith('test-part-'))?.slice(10) || '',
      classes: child.getAttribute('class') || '',
      attrs: readAttrs(child),
      text: getOwnText(child),
      styles: [null, '::before', '::after'].map((pseudo) => readStyle(child, pseudo)),
    })),
  }
}

/*
Every computed property of an element or one of its pseudo-elements. A pseudo-element with no
`content` isn't rendered, so only its `content` is read, which still differs when one side has one
*/
function readStyle(el: Element, pseudo: string | null): Record<string, string> {
  const style = getComputedStyle(el, pseudo)
  if (pseudo) {
    const content = style.getPropertyValue('content')
    if (content === 'none' || content === 'normal') {
      return { content }
    }
  }
  const values: Record<string, string> = {}
  for (let i = 0; i < style.length; i++) {
    values[style[i]] = style.getPropertyValue(style[i])
  }
  return values
}

/*
An element's own text, with the text of the framework wrappers in it, whose children count as its own
*/
function getOwnText(el: Element): string {
  return [...el.childNodes].map((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent
    }
    return node instanceof Element && isFrameworkWrapper(node) ? getOwnText(node) : ''
  }).join('')
}

function isFrameworkWrapper(el: Element): boolean {
  return el.tagName.includes('-') || el.tagName === 'SCHEDULER' || // the Angular fork's host has no dash
    (el.tagName === 'DIV' && (el as HTMLElement).style.display === 'contents' && el.attributes.length === 1)
}

function readAttrs(el: Element): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const attr of el.attributes) {
    if (attr.name !== 'class' && attr.name !== 'style' && !attr.name.startsWith('ng-reflect-')) {
      // ids carry the calendar's instance, ex: fc:10127:title, or React's _r_1_title
      attrs[attr.name] = attr.value.replace(/\bfc:\d+:/g, 'fc:#:').replace(/\b_r_[0-9a-z]+_/g, '_r_#_')
    }
  }
  return attrs
}

/*
What each side does before it's read, so more of the theme's content renders: opens the first
"+more" popover, for its close button, and collapses the first resource group, for its expander's
other icon. Multi-month views skip the popover, which a click there doesn't open in time
*/
export async function interact(root: HTMLElement, withPopover = true) {
  // DOM clicks, not the pointer: a pointer would leave hover and focus styles behind, which differ
  // with where it stopped, and can't click a link scrolled out of view
  const expander = queryParts(root, 'resourceExpander')[0]
  if (expander) {
    expander.click()
    await settle()
  }
  const moreLink = queryParts(root, 'moreLink')[0]
  if (moreLink && withPopover) {
    moreLink.click()
    await settle()
    expect(queryParts(document.body, 'popoverClose').length, 'the popover opened').toBe(1)
  }
}

export async function settle() {
  for (let i = 0; i < 5; i++) {
    await nextFrame()
  }
  await new Promise((resolve) => setTimeout(resolve, 100))
  // then until the layout is the same for three frames running (failing after two seconds)
  let last = ''
  for (let stable = 0, frames = 0; stable < 3; frames++) {
    if (frames === 120) {
      throw new Error('The layout was still changing after 120 frames')
    }
    await nextFrame()
    const signature = getLayoutSignature()
    stable = signature === last ? stable + 1 : 0
    last = signature
  }
}

function nextFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve))
}

function getLayoutSignature(): string {
  let signature = ''
  for (const el of document.body.querySelectorAll('*')) {
    const rect = el.getBoundingClientRect()
    signature += `${rect.left},${rect.top},${rect.width},${rect.height};`
  }
  return signature
}

/*
A side's stylesheets, switched on only while that side renders
*/
export interface StyleToggle {
  enable(): void
  disable(): void
}

export function inlineStyles(texts: string[]): StyleToggle {
  let els: HTMLStyleElement[] = []
  return {
    enable() {
      els = texts.map((text) => {
        const styleEl = document.createElement('style')
        styleEl.textContent = text
        document.head.appendChild(styleEl)
        return styleEl
      })
    },
    disable() {
      els.forEach((styleEl) => styleEl.remove())
      els = []
    },
  }
}

/*
The stylesheets Vite injected for the modules whose path matches, such as a Vue component's
`<style src>`: switched off unless they're the side rendering
*/
export function injectedStyles(pathPart: string): StyleToggle {
  const find = () => [...document.querySelectorAll<HTMLStyleElement>('style[data-vite-dev-id]')]
    .filter((el) => el.getAttribute('data-vite-dev-id')!.includes(pathPart))
  return {
    enable() {
      const els = find()
      if (!els.length) {
        throw new Error(`No stylesheets injected from ${pathPart}`)
      }
      els.forEach((el) => el.removeAttribute('media'))
    },
    disable() {
      find().forEach((el) => el.setAttribute('media', 'not all'))
    },
  }
}

/*
Switches off every stylesheet Vite injected from the forks, so each side starts from none
*/
export function disableInjectedStyles(pathPart: string) {
  for (const el of document.querySelectorAll<HTMLStyleElement>('style[data-vite-dev-id]')) {
    if (el.getAttribute('data-vite-dev-id')!.includes(pathPart)) {
      el.setAttribute('media', 'not all')
    }
  }
}

/*
Whether a computed property may differ, given both sides' styles of one element (or pseudo-element)
*/
export type KnownDifferences = (
  prop: string,
  stock: Record<string, string>,
  fork: Record<string, string>,
  stockEl: RenderedElement,
) => boolean

/*
Lists every element whose tag, attributes, text or computed style differs, walking the two trees
together. `knownDifferences` says which computed properties may differ on an element, and why.
*/
export function compareRendered(
  stock: Rendered['elements'],
  fork: Rendered['elements'],
  knownDifferences: KnownDifferences = () => false,
): string[] {
  if (stock.length !== fork.length) {
    const firstDifferent = stock.findIndex((el, i) => !fork[i] || el.tag !== fork[i].tag || el.part !== fork[i].part)
    const where = firstDifferent === -1 ? '' : `, first at #${firstDifferent}: <${stock[firstDifferent]?.tag}> ${stock[firstDifferent]?.part} stock, <${fork[firstDifferent]?.tag}> ${fork[firstDifferent]?.part} fork`
    return [`element count: ${stock.length} stock, ${fork.length} fork${where}`]
  }
  const differences: string[] = []
  // style differences, grouped by property and values, with the first elements they're on
  const styleDifferences = new Map<string, string[]>()
  stock.forEach((stockEl, i) => {
    const forkEl = fork[i]
    const where = `${stockEl.tag}${stockEl.part ? `.${stockEl.part}` : ''} (#${i})`
    if (stockEl.tag !== forkEl.tag) {
      differences.push(`${where}: <${forkEl.tag}> in the fork`)
      return
    }
    if (JSON.stringify(sortKeys(stockEl.attrs)) !== JSON.stringify(sortKeys(forkEl.attrs))) {
      differences.push(`${where} attributes: ${JSON.stringify(stockEl.attrs)} stock, ${JSON.stringify(forkEl.attrs)} fork`)
    }
    if (stockEl.text !== forkEl.text) {
      differences.push(`${where} text: ${JSON.stringify(stockEl.text)} stock, ${JSON.stringify(forkEl.text)} fork`)
    }
    ;['', '::before', '::after'].forEach((pseudo, j) => {
      // the properties of both sides: a variable only the fork sets is a difference too
      for (const prop of new Set([...Object.keys(stockEl.styles[j]), ...Object.keys(forkEl.styles[j])])) {
        const value = stockEl.styles[j][prop]
        if (forkEl.styles[j][prop] !== value && !knownDifferences(prop, stockEl.styles[j], forkEl.styles[j], stockEl)) {
          const key = `${pseudo || 'element'} ${prop}: ${value} stock, ${forkEl.styles[j][prop]} fork`
          const elements = styleDifferences.get(key) || []
          elements.push(`${where} [${forkEl.classes}]`)
          styleDifferences.set(key, elements)
        }
      }
    })
  })
  for (const [key, elements] of styleDifferences) {
    differences.push(`${key}, on ${elements.length} element(s), first ${elements[0]}`)
  }
  return differences
}

/*
The comparison's differences as an assertion, all of them in its message
*/
export function expectSame(differences: string[]) {
  expect(differences.length, `${differences.length} differences:\n${differences.slice(0, 60).join('\n')}`).toBe(0)
}

function sortKeys(record: Record<string, string>): [string, string][] {
  return Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1))
}


/*
Switches Playwright's emulated media for the page: `colorScheme` for `prefers-color-scheme`, `media`
for print. null switches it off. A command of vitest.render.config.ts
*/
export async function emulateMedia(options: { colorScheme?: 'light' | 'dark' | null, media?: 'screen' | 'print' | null }) {
  await (commands as unknown as { emulateMedia(options: object): Promise<void> }).emulateMedia(options)
}

/*
Runs `fn` in dark mode, set the way `technique` says: `stock` and `prop` with a `data-color-scheme`
attribute on <html> (the calendar's `colorScheme` option sets the same attribute on its own root, which
would differ between the sides), `class` and `attr` with the names the forks were made with, `media`
by emulating `prefers-color-scheme: dark`. null runs it as it is, in light mode
*/
export async function inDarkMode<T>(technique: 'stock' | ColorScheme | null, fn: () => Promise<T>): Promise<T> {
  const html = document.documentElement
  if (technique === 'stock' || technique === 'prop') {
    html.setAttribute('data-color-scheme', 'dark')
  } else if (technique === 'class') {
    html.classList.add(DARK_CLASS)
  } else if (technique === 'attr') {
    html.setAttribute(DARK_ATTR, 'dark')
  } else if (technique === 'media') {
    await emulateMedia({ colorScheme: 'dark' })
  }
  try {
    return await fn()
  } finally {
    html.removeAttribute('data-color-scheme')
    html.classList.remove(DARK_CLASS)
    html.removeAttribute(DARK_ATTR)
    if (technique === 'media') {
      await emulateMedia({ colorScheme: null })
    }
  }
}

/*
A fork's own stylesheets, by file name (`palette.css`, `theme.css`, and `tailwind.css`, its Tailwind
build), and Preflight alone (`preflight.css`)
*/
const forkStylesheets = import.meta.glob<string>(
  ['./.forks/*/*.css', './.forks/angular/*/tailwind.css', './.forks/preflight.css'],
  { query: '?inline', import: 'default' },
)

export async function getForkStylesheet(path: string): Promise<string> {
  const load = forkStylesheets[`./.forks/${path}`]
  if (!load) {
    throw new Error(`No fork stylesheet ${path}`)
  }
  return load()
}

// the fork's Tailwind build (write-forks.ts)
export function getTailwindPath(renderCase: RenderCase): string {
  return `${renderCase.framework === 'angular' ? 'angular/' : ''}${renderCase.id}/tailwind.css`
}

/*
The stock theme's stylesheets, with its default palette, and with Preflight in a Tailwind comparison,
since the stock theme would have it too in a Tailwind app
*/
export async function getStockStyles(renderCase: RenderCase): Promise<StyleToggle> {
  return inlineStyles([
    ...(renderCase.styling === 'tailwind' ? [await getForkStylesheet('preflight.css')] : []),
    getStockThemeCss(renderCase.framework, renderCase.theme),
    getStockPaletteCss(renderCase.framework, renderCase.theme),
  ])
}

/*
A React, Preact or vanilla fork's stylesheets, as the app imports them: theme.css or the Tailwind
build, and palette.css, inlined; a CSS module, which the fork's own module imports, as Vite injected it
*/
export async function getImportedForkStyles(renderCase: RenderCase): Promise<StyleToggle> {
  const palette = await getForkStylesheet(`${renderCase.id}/palette.css`)
  if (renderCase.styling === 'css-modules') {
    return combineStyles(inlineStyles([palette]), injectedStyles(`/.forks/${renderCase.id}/`))
  }
  return inlineStyles([await getForkStylesheet(renderCase.styling === 'tailwind' ? getTailwindPath(renderCase) : `${renderCase.id}/theme.css`), palette])
}

export function combineStyles(...toggles: StyleToggle[]): StyleToggle {
  return {
    enable: () => toggles.forEach((toggle) => toggle.enable()),
    disable: () => toggles.forEach((toggle) => toggle.disable()),
  }
}

/*
The cases of this run's size for one framework
*/
export function getCases(framework: Framework): RenderCase[] {
  return getRenderCases(SIZE).filter((renderCase) => renderCase.framework === framework)
}

export interface Side {
  styles: StyleToggle
  mount: (el: HTMLElement) => (() => void) | Promise<() => void>
}

/*
The comparison, for each of the framework's cases and each of its views: the stock theme rendered,
then the fork, each with only its own stylesheets, must give the same elements. `makeSides` gets the
calendar's options (with the parts plugin and the view plugins) and adds the theme its own way.
*/
export function describeRenderCases(
  framework: Framework,
  plugins: { standard: object[], scheduler: object[] },
  makeSides: (renderCase: RenderCase, options: Record<string, unknown>) => Promise<{ stock: Side, fork: Side }>,
) {
  for (const renderCase of getCases(framework)) {
    const views = getViews(renderCase, SIZE)
    if (!views.length) {
      continue
    }
    describe(renderCase.id, () => {
      for (const view of views) {
        it(`renders ${view} as the stock theme does`, async () => {
          const options = {
            ...(renderCase.scheduler ? OPTIONS : STANDARD_OPTIONS),
            plugins: [partsPlugin, ...plugins.standard, ...(renderCase.scheduler ? plugins.scheduler : [])],
            initialView: view,
            // Cover both input forms, including a callback on themes with their own callback.
            className: renderCase.scheduler
              ? (info: { borderlessTop: boolean }) => !info.borderlessTop && 'app-layout'
              : 'app-layout',
            scopeClass: 'app-scope',
          }
          const { stock, fork } = await makeSides(renderCase, options)
          const read = (isFork: boolean) => async (root: HTMLElement) => {
            await interact(root, view !== 'multiMonthYear')
            // Vanilla renders on the mount element itself.
            const selector = '.app-layout.app-scope'
            const calendars = root.matches(selector) ? [root] : root.querySelectorAll(selector)
            expect(calendars).toHaveLength(1)
            const popovers = queryParts(document.body, 'popover')
            if (isFork && renderCase.styling === 'css') {
              if (renderCase.theme === 'classic') {
                expect([...calendars[0].classList]).toContain('fc-classic-gap-(--fc-classic-toolbar-view-gap)')
              }
              for (const element of [...calendars, ...popovers]) {
                expect(element.classList.contains(`fc-${renderCase.theme}-root-reset`)).toBe(true)
              }
            }
            for (const popover of popovers) {
              expect(popover.classList.contains('app-scope')).toBe(true)
              expect(popover.classList.contains('app-layout')).toBe(false)
            }
          }
          const name = `${renderCase.id}-${view}`
          const dark = renderCase.kind === 'dark'
          const stockResult = await inDarkMode(dark ? 'stock' : null, () => renderAndRead(stock.styles, stock.mount, `${name}-stock`, read(false)))
          const forkResult = await inDarkMode(dark ? renderCase.colorScheme : null, () => renderAndRead(fork.styles, fork.mount, `${name}-fork`, read(true)))

          if (renderCase.styling === 'css') {
            expect(forkResult.classNames.filter((className) => className.startsWith(`fc-${renderCase.theme}-`)).length).toBeGreaterThan(10)
          }
          const knownDifferences = renderCase.styling === 'tailwind'
            ? getTailwindDifferences(renderCase, await getForkStylesheet(getTailwindPath(renderCase)))
            : undefined
          expectSame(compareRendered(stockResult.elements, forkResult.elements, knownDifferences))
        })
      }
    })
  }
}

/*
How a Tailwind fork may differ from the stock theme, each with no effect on what's drawn. Anything else
is a difference
*/
const CLASSIC_SIZE_VARIABLES = new Set(CLASSIC_SIZES_TO_PLAIN.flatMap(([variables]) => variables.match(/--fc-classic-[a-z-]+/g)!))

const PHYSICAL_SIDES: Record<string, string> = {
  'block-start': 'top',
  'block-end': 'bottom',
  'inline-start': 'left',
  'inline-end': 'right',
}

export function getTailwindDifferences(renderCase: RenderCase, tailwindCss: string): KnownDifferences {
  return (prop, stock, fork, stockEl) => {
    // Tailwind's own variables, which its utilities set on each element they style (`--tw-shadow`,
    // `--tw-border-style`) and Preflight registers: how it gets to a value, not the value
    if (prop.startsWith('--tw-')) {
      return true
    }
    // Tailwind's theme variables (`--spacing`, `--text-sm`, `--color-white`), which its build declares
    // on :root for the utilities the fork uses: the stock side has only Preflight's
    if (stock[prop] === undefined && prop.startsWith('--') && !prop.startsWith('--fc-')) {
      return true
    }
    // the same variables in the stock theme.css, renamed there to the theme's prefix
    // (`--fc-classic-border-style` for `--tw-border-style`)
    const internal = prop.match(new RegExp(`^--fc-${renderCase.theme}-(.*)$`))?.[1]
    if (internal && fork[prop] === undefined && tailwindCss.includes(`--tw-${internal}:`)) {
      return true
    }
    // Classic's size variables, which the stock theme.css declares and a Tailwind fork has as plain
    // utilities instead (classic-sizes.ts)
    if (renderCase.theme === 'classic' && CLASSIC_SIZE_VARIABLES.has(prop) && fork[prop] === undefined) {
      return true
    }
    // a border style with no width: Preflight makes every border solid, the stock resets make a
    // button's none, and neither is drawn at 0 px
    const borderSide = prop.match(/^border-(top|right|bottom|left|block-start|block-end|inline-start|inline-end)-style$/)?.[1]
    if (borderSide) {
      const widthProp = `border-${PHYSICAL_SIDES[borderSide] || borderSide}-width`
      return stock[widthProp] === '0px' && fork[widthProp] === '0px'
    }
    // the empty layers of Tailwind's shadow and ring composition, transparent and 0 px
    if (prop === 'box-shadow') {
      return withoutEmptyShadows(stock[prop]) === withoutEmptyShadows(fork[prop])
    }
    // Classic's popover: the size table leaves out `overflow-hidden`, which the stock source has for
    // its corners, and Classic's popover has none (classic-sizes.ts, from theming/'s fork templates)
    if (renderCase.theme === 'classic' && stockEl.part === 'popover' && /^overflow(-[a-z]+)?$/.test(prop)) {
      return stock[prop] === 'hidden' && fork[prop] === 'visible'
    }
    return false
  }
}

function withoutEmptyShadows(value: string | undefined): string | undefined {
  return value?.split(/,\s*(?![^(]*\))/).filter((layer) => layer !== 'rgba(0, 0, 0, 0) 0px 0px 0px 0px').join(', ') || 'none'
}
