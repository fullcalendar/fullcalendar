import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../../../skills/', import.meta.url))
const variants = new Map([
  ['@fullcalendar/react', ''],
  ['@fullcalendar/preact', 'preact'],
  ['@fullcalendar/vue3', 'vue3'],
  ['@fullcalendar/angular', 'angular'],
  ['fullcalendar', 'vanilla'],
  ['@fullcalendar/web-component', 'web-component'],
])

// Every base package has the same installed paths, including links between the two skills.
export function copySkills(packageName: string, distDir: string) {
  const variant = variants.get(packageName)
  if (variant === undefined) {
    return
  }

  const dest = join(distDir, 'skills')
  rmSync(dest, { recursive: true, force: true })
  mkdirSync(join(dest, 'theming'), { recursive: true })
  for (const file of ['SKILL.md', 'views.md', 'dates-and-locales.md']) {
    copyFileSync(join(source, 'theming', file), join(dest, 'theming', file))
  }

  mkdirSync(join(dest, 'upgrade-to-v7'), { recursive: true })
  for (const file of ['SKILL.md', 'theming.md']) {
    copyFileSync(join(source, 'upgrade-to-v7', variant, file), join(dest, 'upgrade-to-v7', file))
  }
}
