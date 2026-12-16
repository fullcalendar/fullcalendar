import { playwright } from '@vitest/browser-playwright'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'
import type { BrowserCommand } from 'vitest/node'
import { configDefaults, defineConfig } from 'vitest/config'

/*
The rendering checks, FORK-CLI.md section 8's release checks: forks rendered next to the stock theme
in Chromium, through Vitest's browser mode. `pnpm test:render` runs Classic (each pull request),
`pnpm test:render:full` every theme (each release). See tests-render/matrix.ts and write-forks.ts.
*/
const VIEWPORT = { width: 1280, height: 1000 }

const size = process.env.FORK_RENDER_SIZE || 'classic'

// CI leaves Angular out: it doesn't build @fullcalendar/angular, a standing decision. The release runs it
const skipAngular = Boolean(process.env.THEME_FORK_SKIP_ANGULAR)
const testPreact10 = Boolean(process.env.TEST_PREACT_10)

/*
Preact's JSX, in the Preact test and the Preact forks, where everything else's is React's
*/
const preactJsx = {
  name: 'preact-jsx',
  enforce: 'pre' as const,
  async transform(code: string, id: string) {
    const path = id.split('?')[0]
    if (/\/tests-render\/(preact\.test\.tsx|\.forks\/preact-[^/]+\/[^/]+\.[jt]sx)$/.test(path)) {
      const result = await transform(code, {
        loader: path.endsWith('x') ? (path.endsWith('.tsx') ? 'tsx' : 'jsx') : 'ts',
        jsx: 'automatic',
        jsxImportSource: 'preact',
        sourcefile: path,
        sourcemap: true,
      })
      return { code: result.code, map: result.map }
    }
  },
}

const emulateMedia: BrowserCommand<[{ colorScheme?: 'light' | 'dark' | null, media?: 'screen' | 'print' | null }]> = async (context, options) => {
  if (context.provider.name !== 'playwright') {
    throw new Error('emulateMedia needs Playwright')
  }
  await (context as unknown as { page: { emulateMedia(options: object): Promise<void> } }).page.emulateMedia(options)
}

export default defineConfig({
  plugins: [preactJsx, vue()],
  esbuild: { jsx: 'automatic' },
  define: {
    __FORK_RENDER_SIZE__: JSON.stringify(size),
    __PREACT_MAJOR__: testPreact10 ? 10 : 11,
  },
  resolve: {
    // the MUI forks' and the stock MUI components' MUI, from @fullcalendar/mui's install, since this
    // package doesn't depend on it (the stock components are copied in beside the forks, so that the
    // rest of what they import resolves as the forks' does: React, from its own install, is a copy of
    // its own)
    alias: {
      // Run the native connector and its generated forks on the app's older peer, including hooks and JSX.
      ...(testPreact10 ? { preact: 'preact10' } : {}),
      '@mui/material': fileURLToPath(new URL('../../../theming/ui-mui/node_modules/@mui/material', import.meta.url)),
      '@mui/icons-material': fileURLToPath(new URL('../../../theming/ui-mui/node_modules/@mui/icons-material', import.meta.url)),
      // the Angular hosts write-forks.ts compiles (types: tests-render/angular-hosts.d.ts)
      '#angular-hosts': fileURLToPath(new URL('./tests-render/.forks/angular/out/hosts.js', import.meta.url)),
    },
    // the linked connectors have their own copies otherwise, Angular's at another version
    dedupe: ['react', 'react-dom', 'preact', 'preact10', 'vue', '@angular/core', '@angular/common', '@angular/compiler', '@angular/platform-browser'],
  },
  // what the MUI checks load, bundled before the tests start: found mid-run, Vite reloads the page
  // with a second copy of React, and the stock side's hooks fail
  optimizeDeps: {
    include: [
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      '@mui/material/styles',
      '@mui/material/Box',
      '@mui/material/Button',
      '@mui/material/IconButton',
      '@mui/material/Typography',
      '@mui/material/ToggleButton',
      '@mui/material/ToggleButtonGroup',
      '@mui/icons-material/ChevronLeft',
      '@mui/icons-material/ChevronRight',
      '@mui/icons-material/Close',
      '@mui/icons-material/ExpandMore',
    ],
  },
  server: {
    fs: { allow: [fileURLToPath(new URL('../../..', import.meta.url))] },
    watch: { ignored: ['**/tests/**'] }, // the Node tests' projects, with tsconfigs of their own
  },
  test: {
    include: ['tests-render/**/*.test.{ts,tsx}'],
    exclude: [...configDefaults.exclude, ...(skipAngular ? ['tests-render/angular.test.ts'] : [])],
    globalSetup: ['tests-render/write-forks.ts'],
    testTimeout: 180_000,
    fileParallelism: false, // one calendar on the page at a time
    onConsoleLog(log) {
      if (log.includes('ResizeObserver loop')) {
        return false
      }
    },
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        contextOptions: { viewport: VIEWPORT, timezoneId: 'America/New_York' },
      }),
      viewport: VIEWPORT,
      instances: [{ browser: 'chromium' }],
      commands: { emulateMedia },
    },
  },
})
