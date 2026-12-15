import { describe, expect, it } from 'vitest'
import { forkTheme as forkReact, listThemes, templates as reactTemplates } from '../src/entries/react.ts'
import { forkTheme as forkVanilla } from '../src/entries/vanilla.ts'
import { forkTheme as forkVue } from '../src/entries/vue3.ts'
import { forkTheme as forkAngular, listThemes as listAngularThemes } from '../src/entries/angular.ts'
import { forkTheme as forkWebComponent, listThemes as listWebComponentThemes } from '../src/entries/web-component.ts'
import type { ForkOptions } from '../src/core/types.ts'

describe('palette.css', () => {
  const dark = (options: Partial<ForkOptions>) => {
    const css = forkReact({ theme: 'breezy', paletteOnly: true, colorScheme: 'prop', ...options } as ForkOptions).files['palette.css']
    return css.match(/@media[^{]*\{\s*[^{]*\{/)![0]
  }

  it('keeps the stock selector for prop', () => {
    expect(dark({ colorScheme: 'prop' })).toBe('@media not print {\n  [data-color-scheme=dark] {')
  })
  it('takes a class', () => {
    expect(dark({ colorScheme: 'class', darkClass: 'dark' })).toBe('@media not print {\n  .dark {')
  })
  it('takes an attribute', () => {
    expect(dark({ colorScheme: 'attr', darkAttr: 'data-theme' })).toBe('@media not print {\n  [data-theme=dark] {')
  })
  it('takes the media query', () => {
    expect(dark({ colorScheme: 'media' })).toBe('@media screen and (prefers-color-scheme: dark) {\n  :root {')
  })

  it('writes palette.css alone for a palette-only fork, with the chosen palette', () => {
    const result = forkReact({ theme: 'breezy', palette: 'rose', paletteOnly: true, colorScheme: 'class', darkClass: 'dark', outDir: 'src/theme' })
    expect(Object.keys(result.files)).toEqual(['palette.css'])
    expect(result.files['palette.css']).toMatch(/^\/\*\nForked from @fullcalendar\/react@[\d.]+ themes\/breezy, palette rose\n/)
    expect(result.files['palette.css']).toContain('Command: npx @fullcalendar/react theme-fork breezy --out src/theme --palette rose --palette-only --color-scheme class --dark-class dark\n')
    expect(result.instructions.removeImports).toContain('@fullcalendar/react/themes/breezy/palettes/indigo.css')
    expect(result.instructions.keepImports).toContain('@fullcalendar/react/themes/breezy/theme.css')
    expect(result.instructions.addImports).toEqual(['palette.css'])
  })
})

describe('options', () => {
  const base = { theme: 'classic', styling: 'css', colorScheme: 'prop' } as ForkOptions
  const codeOf = (options: Partial<ForkOptions>) => {
    try {
      forkReact({ ...base, ...options } as ForkOptions)
    } catch (error: any) {
      return error.code
    }
    return 'ok'
  }

  it('distinguishes missing and invalid inputs from unsupported variants', () => {
    expect(codeOf({ theme: 'bootstrap5' as any })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ theme: 'nope' as any })).toBe('INVALID_INPUT')
    expect(codeOf({ theme: undefined })).toBe('INPUT_MISSING')
    expect(codeOf({ palette: 'purple' })).toBe('UNSUPPORTED_VARIANT') // Classic has one palette
    expect(codeOf({ theme: 'monarch', palette: 'nope' })).toBe('INVALID_INPUT')
    expect(codeOf({ theme: 'monarch', palette: 'red' })).toBe('ok')
    expect(codeOf({ styling: undefined })).toBe('INPUT_MISSING')
    expect(codeOf({ styling: 'sass' as any })).toBe('INVALID_INPUT')
    expect(codeOf({ colorScheme: 'auto' as any })).toBe('INVALID_INPUT')
    expect(codeOf({ outDir: 'a\nb' })).toBe('INVALID_INPUT')
    expect(codeOf({ colorScheme: undefined })).toBe('INPUT_MISSING')
    expect(codeOf({ colorScheme: 'class' })).toBe('INPUT_MISSING')
    expect(codeOf({ colorScheme: 'class', darkClass: '.dark' })).toBe('INVALID_INPUT')
    expect(codeOf({ colorScheme: 'attr' })).toBe('INPUT_MISSING')
    expect(codeOf({ colorScheme: 'attr', darkAttr: 'data.theme' })).toBe('INVALID_INPUT')
    expect(codeOf({ theme: 'monarch', palette: 'constructor' })).toBe('INVALID_INPUT')
    expect(codeOf({ prefix: 'fc-' })).toBe('INVALID_INPUT')
    expect(codeOf({ prefix: '1x-' })).toBe('INVALID_INPUT')
    expect(codeOf({ prefix: 'cal-' })).toBe('ok')
    expect(codeOf({ colorScheme: 'class', darkClass: 'fc-classic-flex' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ colorScheme: 'class', darkClass: 'cal-hidden', prefix: 'cal-' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ colorScheme: 'class', darkClass: 'fc-classic-flex', prefix: 'cal-' })).toBe('ok')
    expect(codeOf({ colorScheme: 'class', darkClass: 'fc-classic-flex', styling: 'css-modules' })).toBe('ok')
    // a class only the scheduler has, in a fork without it
    expect(codeOf({ colorScheme: 'class', darkClass: 'fc-classic-size-4' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ colorScheme: 'class', darkClass: 'fc-classic-size-4', scheduler: false })).toBe('ok')
  })

  it('rejects a prefix outside a full plain CSS fork', () => {
    expect(codeOf({ styling: 'tailwind', prefix: 'cal-' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ styling: 'css-modules', prefix: 'cal-' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ paletteOnly: true, prefix: 'cal-' })).toBe('UNSUPPORTED_VARIANT')
    expect(() => forkWebComponent({ theme: 'classic', colorScheme: 'prop', paletteOnly: true, prefix: 'cal-' }))
      .toThrow(expect.objectContaining({ code: 'UNSUPPORTED_VARIANT' }))
  })

  it('lists the themes', () => {
    const listing = listThemes()
    expect(listing.package).toBe('@fullcalendar/react')
    expect(listing.themes.find((theme) => theme.name === 'monarch')).toEqual({
      name: 'monarch',
      palettes: ['blue', 'green', 'purple', 'red', 'yellow'],
      defaultPalette: 'purple',
    })
    expect(listing.themes.find((theme) => theme.name === 'classic')).toEqual({ name: 'classic', palettes: [], defaultPalette: null })
    expect(listing.stylings).toEqual(['tailwind', 'css', 'css-modules'])
  })
})

describe('the provenance header and the wiring', () => {
  it('names every choice in the command', () => {
    const result = forkReact({ theme: 'monarch', styling: 'tailwind', colorScheme: 'prop', scheduler: false, typescript: false, outDir: 'src/calendar theme' })
    expect(result.files['EventCalendar.jsx'].split('\n').slice(0, 3)).toEqual([
      `// Forked from @fullcalendar/react@${reactTemplates.version} themes/monarch, palette purple`,
      '// Command: npx @fullcalendar/react theme-fork monarch --out \'src/calendar theme\' --palette purple --styling tailwind --color-scheme prop --js --no-scheduler',
      '',
    ])
    // without a trailing slash, as the CLI passes --out, so the command writes the same bytes
    expect(forkReact({ theme: 'classic', styling: 'css', colorScheme: 'prop', outDir: 'fork/' }).command).toContain('--out fork --')
    expect(result.command).toBe('npx @fullcalendar/react theme-fork monarch --out \'src/calendar theme\' --palette purple --styling tailwind --color-scheme prop --js --no-scheduler')
  })

  it('keeps a path from ending a CSS header\'s comment', () => {
    const { files } = forkReact({ theme: 'classic', styling: 'css', colorScheme: 'prop', outDir: 'theme*/fork' })
    expect(files['theme.css'].split('*/')[0]).toContain('*\\/fork')
    expect(files['theme.css'].indexOf('*/')).toBe(files['theme.css'].indexOf('\n*/\n') + 1)
  })

  it('tells a React app what to swap', () => {
    const { instructions } = forkReact({ theme: 'classic', styling: 'css', colorScheme: 'prop', scheduler: false })
    expect(instructions.removeImports).toEqual([
      '@fullcalendar/react/themes/classic',
      '@fullcalendar/react/themes/classic/theme.css',
      '@fullcalendar/react/themes/classic/palette.css',
    ])
    expect(instructions.keepImports).toEqual(['@fullcalendar/react/skeleton.css'])
    expect(instructions.addImports).toEqual(['theme.css', 'palette.css'])
    expect(instructions.components).toEqual([
      { from: 'FullCalendar', to: 'EventCalendar', file: 'EventCalendar.tsx', importKind: 'named' },
    ])
  })

  it('tells a vanilla app what to swap', () => {
    const { instructions } = forkVanilla({ theme: 'pulse', styling: 'css-modules', colorScheme: 'prop' })
    expect(instructions.addImports).toEqual(['palette.css']) // theme.module.css comes with the plugin
    expect(instructions.components).toEqual([
      { from: 'themePlugin', to: 'eventCalendarTheme', file: 'event-calendar.ts', importKind: 'default' },
      { from: 'themePlugin', to: 'schedulerTheme', file: 'scheduler.ts', importKind: 'default' },
    ])
  })
})

describe('Vue, Angular and the Web Component', () => {
  it('tell a Vue app what to swap', () => {
    const { instructions } = forkVue({ theme: 'classic', styling: 'css', colorScheme: 'prop' })
    expect(instructions.removeImports).toContain('@fullcalendar/vue3/themes/classic/theme.css')
    expect(instructions.addImports).toEqual([]) // the components load their stylesheets
    expect(instructions.components).toEqual([
      { from: 'FullCalendar', to: 'Scheduler', file: 'Scheduler.vue', importKind: 'default' },
      { from: 'FullCalendar', to: 'EventCalendar', file: 'EventCalendar.vue', importKind: 'default' },
    ])
  })

  it('tell a Vue or Angular app to move its own content into the fork, after the render step', () => {
    const steps = (fork: typeof forkAngular, scheduler: boolean) => (
      fork({ theme: 'classic', styling: 'css', colorScheme: 'prop', outDir: 'src/theme', scheduler }).instructions.steps
    )
    const vue = steps(forkVue, true)
    expect(vue[vue.findIndex((step) => step.startsWith('Render <Scheduler>')) + 1]).toBe(
      'Move any slots you passed to <FullCalendar> into the template of src/theme/EventCalendar.vue (or of ' +
      'src/theme/Scheduler.vue, for the resource views\' content): a fork\'s content is edited in its own files',
    )
    expect(vue.join('\n')).not.toContain('and slots')
    expect(steps(forkVue, false)).toContain(
      'Move any slots you passed to <FullCalendar> into the template of src/theme/EventCalendar.vue: a fork\'s ' +
      'content is edited in its own files',
    )
    const angular = steps(forkAngular, true)
    expect(angular[angular.findIndex((step) => step.startsWith('Render <scheduler>')) + 1]).toBe(
      'Move any <ng-template>s you had inside <full-calendar> into src/theme/event-calendar.component.html (or ' +
      'src/theme/scheduler.component.html, for the resource views\' content): the fork\'s components take none',
    )
    expect(steps(forkAngular, false)).toContain(
      'Move any <ng-template>s you had inside <full-calendar> into src/theme/event-calendar.component.html: the ' +
      'fork\'s component takes none',
    )
    for (const fork of [forkReact, forkVanilla]) {
      expect(steps(fork, true).join('\n')).not.toContain('Move any')
    }
  })

  it('tell an Angular app what to swap', () => {
    const { instructions } = forkAngular({ theme: 'classic', styling: 'css', colorScheme: 'prop', scheduler: false })
    expect(instructions.addImports).toEqual([])
    expect(instructions.components).toEqual([
      { from: 'FullCalendarModule', to: 'EventCalendarComponent', file: 'event-calendar.component.ts', importKind: 'named' },
    ])
    expect(instructions.steps.join('\n')).toContain('Render <event-calendar> in place of <full-calendar>')
    // its stylesheets are in the global stylesheet (or angular.json), not imports
    expect(instructions.steps[0]).toBe(
      'Remove the stock theme\'s import, @fullcalendar/angular/themes/classic, and its stylesheets from your global ' +
      'stylesheet, src/styles.css (or angular.json\'s `styles`): @fullcalendar/angular/themes/classic/theme.css, ' +
      '@fullcalendar/angular/themes/classic/palette.css',
    )
    expect(instructions.steps[1]).toBe('Keep @fullcalendar/angular/skeleton.css there. The fork\'s stylesheets come with its components')
    const paletteOnly = forkAngular({ theme: 'classic', paletteOnly: true, colorScheme: 'prop', outDir: 'src/theme' })
    expect(paletteOnly.instructions.steps.slice(0, 2)).toEqual([
      'Remove the stock palette from your global stylesheet, src/styles.css (or angular.json\'s `styles`): @fullcalendar/angular/themes/classic/palette.css',
      'Add src/theme/palette.css there in its place',
    ])
  })

  it('refuse what Angular forks can\'t be', () => {
    const codeOf = (options: Partial<ForkOptions>) => {
      try {
        forkAngular({ theme: 'classic', styling: 'css', colorScheme: 'prop', ...options } as ForkOptions)
      } catch (error: any) {
        return error.code
      }
      return 'ok'
    }
    expect(codeOf({ styling: 'css-modules' })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ typescript: false })).toBe('UNSUPPORTED_VARIANT')
    expect(codeOf({ typescript: true })).toBe('ok')
    expect(listAngularThemes().stylings).toEqual(['tailwind', 'css'])
  })

  it('give the Web Component palettes only', () => {
    expect(() => forkWebComponent({ theme: 'classic', styling: 'css', colorScheme: 'prop' }))
      .toThrow(expect.objectContaining({ code: 'UNSUPPORTED_VARIANT' }))
    const result = forkWebComponent({ theme: 'monarch', palette: 'red', paletteOnly: true, colorScheme: 'class', darkClass: 'dark' })
    expect(Object.keys(result.files)).toEqual(['palette.css'])
    expect(result.files['palette.css']).toContain('.dark {')
    expect(result.instructions.removeImports).toContain('@fullcalendar/web-component/themes/monarch/palettes/purple.css')
    expect(result.instructions.keepImports).toEqual([
      '@fullcalendar/web-component/skeleton.styles',
      '@fullcalendar/web-component/themes/monarch',
      '@fullcalendar/web-component/themes/monarch/theme.styles',
    ])
    expect(listWebComponentThemes().stylings).toEqual([])
  })
})
