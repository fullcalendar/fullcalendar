import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const source = fileURLToPath(new URL('../../../skills/', import.meta.url))
const frameworks = new Map([
  ['@fullcalendar/react', { id: 'react', label: 'React' }],
  ['@fullcalendar/preact', { id: 'preact', label: 'Preact' }],
  ['@fullcalendar/vue3', { id: 'vue3', label: 'Vue 3' }],
  ['@fullcalendar/angular', { id: 'angular', label: 'Angular' }],
  ['fullcalendar', { id: 'vanilla', label: 'Vanilla JS' }],
  ['@fullcalendar/web-component', { id: 'web-component', label: 'Web Component' }],
])

// Skill discovery puts all dependencies in one namespace. Angular apps also install Vanilla JS.
export function copySkills(packageName: string, distDir: string) {
  const framework = frameworks.get(packageName)
  if (!framework) {
    return
  }

  const { id, label } = framework
  const dest = join(distDir, 'skills')
  rmSync(dest, { recursive: true, force: true })

  const theming = `fullcalendar-${id}-theming`
  const upgrade = `fullcalendar-${id}-upgrade-to-v7`
  const upgradeSource = join(source, 'upgrade-to-v7', id === 'react' ? '' : id)

  mkdirSync(join(dest, theming), { recursive: true })
  const guide = readFileSync(join(source, 'theming', 'SKILL.md'), 'utf8')
  writeFileSync(join(dest, theming, 'SKILL.md'), guide
    .replace('name: theming', `name: ${theming}`)
    .replace('description:\n', `description:\n  For ${label} projects.\n`))
  for (const file of ['views.md', 'dates-and-locales.md']) {
    copyFileSync(join(source, 'theming', file), join(dest, theming, file))
  }

  mkdirSync(join(dest, upgrade), { recursive: true })
  const procedure = readFileSync(join(upgradeSource, 'SKILL.md'), 'utf8')
  writeFileSync(join(dest, upgrade, 'SKILL.md'), procedure.replace('name: upgrade-to-v7', `name: ${upgrade}`))
  const reference = readFileSync(join(upgradeSource, 'theming.md'), 'utf8')
  writeFileSync(join(dest, upgrade, 'theming.md'), reference.replaceAll('../theming/SKILL.md', `../${theming}/SKILL.md`))
}
