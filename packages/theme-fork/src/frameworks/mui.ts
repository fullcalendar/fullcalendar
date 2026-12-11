import type { ComponentAdapter } from '../core/framework.ts'
import { getStockImports } from '../core/stock-imports.ts'

/*
MUI (@fullcalendar/mui): React components that take their colors from the app's MUI theme. Its themes
are component files, which a fork copies with their classes transformed (src/prepare/mui.ts), so its
wiring is its own: the fork's components replace the stock ones, and take no plugins
*/
export const muiAdapter: ComponentAdapter = {
  name: 'mui',
  packageName: '@fullcalendar/mui',
  stylings: ['tailwind', 'css', 'css-modules'],
  noPalettes: true,

  getStockImports: (theme) => ({
    theme: `@fullcalendar/mui/${theme}/EventCalendar`,
    themeCss: `@fullcalendar/mui/${theme}/theme.css`,
    palettes: [],
    skeleton: '@fullcalendar/react/skeleton.css',
  }),

  // each stock component, and the fork's that takes its place
  getComponents: (options) => {
    const extension = options.typescript ? '.tsx' : '.jsx'
    const components = [
      { from: 'EventCalendar', to: 'EventCalendar', file: 'EventCalendar' + extension, importKind: 'default' as const },
    ]
    if (options.scheduler) {
      for (const from of ['ResourceTimeline', 'ResourceTimeGrid']) {
        components.push({ from, to: 'Scheduler', file: 'Scheduler' + extension, importKind: 'default' as const })
      }
    }
    return components
  },

  getRenderStep(components, out) {
    const eventCalendar = components.find((item) => item.to === 'EventCalendar')!
    const scheduler = components.find((item) => item.to === 'Scheduler')
    return `Render <EventCalendar> from ${out}/${eventCalendar.file} in place of the stock EventCalendar` +
      (scheduler ? `, and <Scheduler> from ${out}/${scheduler.file} in place of ResourceTimeline or ResourceTimeGrid` : '')
  },

  getInstructions(theme, options, fileNames) {
    const out = options.outDir.replace(/\/$/, '')
    const stockImports = getStockImports(muiAdapter, options.theme, [])
    const stockComponents = theme.stock!.filter((item) => options.scheduler || item.fork !== 'Scheduler')
    const components = muiAdapter.getComponents(options)
    const componentImports = stockComponents.map((item) => `${muiAdapter.packageName}/${options.theme}/${item.name}`)
    // without the scheduler, the app may still render the stock ResourceTimeline or ResourceTimeGrid,
    // which need the stock stylesheet, so it's only removed when they're replaced too
    const removeImports = options.scheduler ? [...componentImports, stockImports.themeCss] : componentImports
    const stylesheet = fileNames.find((name) => name === 'theme.css')
    const steps: string[] = []

    if (options.scheduler) {
      steps.push(`Remove the stock components' imports: ${removeImports.join(', ')}`)
    } else {
      steps.push(
        `Remove the stock EventCalendar's import, ${componentImports[0]}, and ${stockImports.themeCss} too, ` +
        'unless the app still renders the stock ResourceTimeline or ResourceTimeGrid, which need it',
      )
    }
    if (stylesheet) {
      steps.push(`Import ${out}/${stylesheet}, and keep ${stockImports.skeleton}`)
    } else if (options.styling === 'css-modules') {
      steps.push(`Keep ${stockImports.skeleton}. The fork's stylesheet comes with its components`)
    } else {
      steps.push(`Keep ${stockImports.skeleton}`)
    }

    steps.push(muiAdapter.getRenderStep(components, out))
    steps.push(
      'Unlike the stock components, the fork\'s include no plugins: pass the views\' plugins in `plugins`, ' +
      'the toolbar\'s views in `availableViews`, which is required, and the views nav links go to in ' +
      '`navLinkDayClick` and `navLinkWeekClick`. The stock ones had these:',
    )
    for (const item of stockComponents) {
      steps.push(
        `${item.name}: the plugins ${item.plugins.join(', ')}; the views ${item.availableViews.join(', ')}; ` +
        `nav links to ${item.navLinks.join(' and ')}`,
      )
    }
    if (options.styling === 'tailwind') {
      steps.push(`Make sure Tailwind 4 scans ${out}, which it does by default unless the folder is git-ignored`)
    }
    steps.push('The colors come from the app\'s MUI theme, which needs `cssVariables: true`, as the stock components do')

    return {
      removeImports,
      keepImports: [stockImports.skeleton],
      addImports: stylesheet ? [stylesheet] : [],
      components,
      steps,
    }
  },
}
