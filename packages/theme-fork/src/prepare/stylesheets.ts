import { EditableCode } from '../core/edits.ts'
import type { ThemeStylesheet } from '../core/fork-file.ts'
import { buildModuleNames } from '../core/module-names.ts'
import { rewriteCss } from './css.ts'
import { diffEdits } from './diff.ts'

const CLASS_MARK_RE = /\{\{([^}]+)\}\}/g

/*
A stock theme.css as forks take it (core/fork-file.ts): the rules for the classes a fork with the
scheduler uses, each class marked, and the edits that leave out the scheduler's rules, and the rules a
CSS module can't hold. `used` and `usedWithoutScheduler` are the classes a fork's code uses, with and
without the scheduler: the same for every framework (fork-files.ts checks).

It checks what a fork relies on: the CSS has no `{{` or `}}` of its own; every class the code uses has
a rule; the rules' classes are the code's, so a fork reads its classes from the stylesheet; no class
starts with a digit, which a selector escapes, so a prefix goes before the escaped name as it is; and
a CSS module's names from the rules kept are the ones the stock stylesheet's would give.
*/
export function prepareStylesheet(
  theme: string,
  themeCss: string,
  used: Set<string>,
  usedWithoutScheduler: Set<string>,
): ThemeStylesheet {
  // a fork reads every `{{…}}` as a class's mark, wherever it is
  if (/\{\{|\}\}/.test(themeCss)) {
    throw new Error(`${theme}'s theme.css has a {{ or }}, which a fork would read as a class`)
  }
  const stockClasses = rewriteCss(themeCss, { rename: (name) => name }).classNames
  for (const className of used) {
    if (!stockClasses.has(className)) {
      throw new Error(`The theme's theme.css has no rule for ${className}`)
    }
  }

  const write = (keep: Set<string>, isModule = false) => (
    rewriteCss(themeCss, { rename: (name) => name, keep: (name) => keep.has(name), mark: true }, isModule)
  )
  const { css } = write(used)
  const module = write(used, true)
  const moduleWithoutScheduler = write(usedWithoutScheduler, true)
  const sheet: ThemeStylesheet = {
    css,
    edits: {
      noScheduler: diffEdits(css, write(usedWithoutScheduler).css),
      cssModules: diffEdits(css, module.css),
    },
    classless: module.classless,
  }

  // the edits go together
  const s = new EditableCode(css)
  s.apply(sheet.edits.noScheduler)
  s.apply(sheet.edits.cssModules)
  if (s.toString() !== moduleWithoutScheduler.css || moduleWithoutScheduler.classless !== module.classless) {
    throw new Error('The stylesheet\'s edits without the scheduler and for a CSS module don\'t go together')
  }

  for (const [keep, text] of [[used, css], [usedWithoutScheduler, write(usedWithoutScheduler).css]] as const) {
    const marked = [...text.matchAll(CLASS_MARK_RE)].map((match) => match[1])
    const leadingDigit = marked.find((name) => /^-?\\3\d/.test(name))
    if (leadingDigit) {
      throw new Error(`A class starts with a digit, which a prefix would leave escaped: ${leadingDigit}`)
    }
    const markedClasses = new Set(rewriteCss(text.replace(CLASS_MARK_RE, '$1'), { rename: (name) => name }).classNames)
    if (markedClasses.size !== keep.size || [...keep].some((name) => !markedClasses.has(name))) {
      throw new Error('The stylesheet\'s rules select other classes than the code uses')
    }
  }

  const keptNames = buildModuleNames(rewriteCss(css.replace(CLASS_MARK_RE, '$1'), { rename: (name) => name }).classNames, theme)
  const stockNames = buildModuleNames([...stockClasses, ...used], theme)
  for (const [className, name] of keptNames) {
    if (stockNames.get(className) !== name) {
      throw new Error(`The CSS module's name for ${className} would depend on the rules a fork leaves out`)
    }
  }

  return sheet
}
