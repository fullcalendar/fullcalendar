/*
Rewrites the class selectors of a stock theme.css, the way the build does for the published themes
(rollup-plugins-theming.ts, `transformCss`), without a CSS library: the hand-compiled theme.css files
are plain rules, @media and @supports blocks, and comments. The build keeps the rules a fork uses, and
marks their classes for a fork to rename (stylesheets.ts).
*/
import { unescapeIdent } from '../core/stylesheet.ts'
import { tidy } from '../core/text.ts'

interface CssRule {
  kind: 'rule'
  start: number // where its selector starts
  end: number // after its closing brace
  selectors: string[] // split on top-level commas, trimmed
  bodyStart: number // its opening brace
}

interface CssAtRule {
  kind: 'at-rule'
  start: number
  end: number
  children: CssNode[]
}

interface CssComment {
  kind: 'comment'
  start: number
  end: number
}

type CssNode = CssRule | CssAtRule | CssComment

export interface CssRewrite {
  rename: (className: string) => string // takes and returns unescaped class names
  keep?: (className: string) => boolean // a selector goes when one of its classes isn't kept
  mark?: boolean // each class as `{{name}}`, for a fork to rename (core/stylesheet.ts)
}

export interface CssRewriteResult {
  css: string
  classNames: Set<string> // every class the kept rules select, renamed
  classless: string // the rules with no class in them, ex: :where(:root), with their comments
}

/*
Renames each class, drops the selectors whose classes aren't all kept, then the rules and blocks left
with none. With `extractClassless`, rules with no class at all move out into `classless`, for a CSS
module, which can't hold them.
*/
export function rewriteCss(css: string, rewrite: CssRewrite, extractClassless = false): CssRewriteResult {
  const nodes = parseCss(css)
  const classNames = new Set<string>()
  const classlessParts: string[] = []

  function print(nodes: CssNode[], isTopLevel: boolean): string {
    let out = ''
    let cursor = nodes.length ? nodes[0].start : 0
    let pending: { gap: string, text: string } | null = null // a comment right before a rule goes or stays with it

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i]
      const gap = css.slice(cursor, node.start)
      cursor = node.end

      if (node.kind === 'comment') {
        const next = nodes[i + 1]
        if (next && next.kind === 'rule' && !/\n\s*\n/.test(css.slice(node.end, next.start))) {
          pending = { gap, text: css.slice(node.start, next.start) }
          cursor = next.start
          continue
        }
        out += (out ? gap : '') + css.slice(node.start, node.end)
        continue
      }

      let text: string | null
      if (node.kind === 'rule') {
        text = printRule(node)
        if (text !== null && extractClassless && !hasClass(node)) {
          if (!isTopLevel) {
            throw new Error(`A rule with no class inside an @-rule can't move out of a CSS module: ${css.slice(node.start, node.end)}`)
          }
          classlessParts.push((pending ? pending.text : '') + text)
          text = null
        }
      } else {
        const inner = print(node.children, false)
        text = inner
          ? css.slice(node.start, node.children[0].start) + inner + css.slice(node.children[node.children.length - 1].end, node.end)
          : null
      }

      if (text !== null) {
        out += (out ? (pending ? pending.gap : gap) : '') + (pending ? pending.text : '') + text
      }
      pending = null
    }

    return out
  }

  function printRule(rule: CssRule): string | null {
    const kept: string[] = []

    for (const selector of rule.selectors) {
      const classes = getClasses(selector)
      if (rewrite.keep && classes.some((c) => c.topLevel && !rewrite.keep!(c.name))) {
        continue
      }
      kept.push(renameClasses(selector, rewrite.rename, rewrite.mark))
      for (const c of classes) {
        classNames.add(rewrite.rename(c.name))
      }
    }

    if (!kept.length) {
      return null
    }

    const selectorText = css.slice(rule.start, rule.bodyStart)
    const separator = selectorText.includes('\n') ? ',\n' : ', '
    const trailing = selectorText.match(/\s*$/)![0]
    return kept.join(separator) + trailing + css.slice(rule.bodyStart, rule.end)
  }

  const printed = print(nodes, true)
  const leading = nodes.length ? css.slice(0, nodes[0].start) : css

  return {
    css: tidy(leading + printed + '\n'),
    classNames,
    classless: classlessParts.length ? classlessParts.join('\n\n') + '\n' : '',
  }
}

function hasClass(rule: CssRule): boolean {
  const withClass = rule.selectors.filter((selector) => getClasses(selector).length > 0)
  if (withClass.length && withClass.length < rule.selectors.length) {
    throw new Error(`A rule mixes selectors with and without a class: ${rule.selectors.join(', ')}`)
  }
  return withClass.length > 0
}

export function parseCss(css: string): CssNode[] {
  let i = 0

  function parseList(): CssNode[] {
    const nodes: CssNode[] = []

    while (i < css.length) {
      i = skipWhitespace(css, i)
      if (i >= css.length || css[i] === '}') {
        break
      }
      if (css.startsWith('/*', i)) {
        const end = commentEnd(css, i)
        nodes.push({ kind: 'comment', start: i, end })
        i = end
        continue
      }

      const start = i
      const braceAt = findOpenBrace(css, i)
      if (css[start] === '@') {
        i = braceAt + 1
        const children = parseList()
        i = skipWhitespace(css, i)
        if (css[i] !== '}') {
          throw new Error(`Unclosed @-rule at ${start}`)
        }
        i++
        nodes.push({ kind: 'at-rule', start, end: i, children })
      } else {
        const end = findCloseBrace(css, braceAt) + 1
        nodes.push({
          kind: 'rule',
          start,
          end,
          bodyStart: braceAt,
          selectors: splitTopLevel(css.slice(start, braceAt), ',').map((sel) => sel.trim()),
        })
        i = end
      }
    }

    return nodes
  }

  const nodes = parseList()
  if (skipWhitespace(css, i) < css.length) {
    throw new Error(`Unexpected } at ${i}`)
  }
  return nodes
}

function skipWhitespace(css: string, i: number): number {
  while (i < css.length && /\s/.test(css[i])) {
    i++
  }
  return i
}

function commentEnd(css: string, i: number): number {
  const end = css.indexOf('*/', i + 2)
  if (end === -1) {
    throw new Error(`Unclosed comment at ${i}`)
  }
  return end + 2
}

function stringEnd(css: string, i: number): number {
  for (let j = i + 1; j < css.length; j++) {
    if (css[j] === '\\') {
      j++
    } else if (css[j] === css[i]) {
      return j
    }
  }
  throw new Error(`Unclosed string at ${i}`)
}

function findOpenBrace(css: string, i: number): number {
  for (; i < css.length; i++) {
    if (css[i] === '\\') {
      i++
    } else if (css.startsWith('/*', i)) {
      i = commentEnd(css, i) - 1
    } else if (css[i] === '{') {
      return i
    }
  }
  throw new Error('Expected {')
}

function findCloseBrace(css: string, openAt: number): number {
  let depth = 0
  for (let i = openAt; i < css.length; i++) {
    const char = css[i]
    if (char === '\\') {
      i++
    } else if (css.startsWith('/*', i)) {
      i = commentEnd(css, i) - 1
    } else if (char === '"' || char === '\'') {
      i = stringEnd(css, i)
    } else if (char === '{') {
      depth++
    } else if (char === '}') {
      depth--
      if (!depth) {
        return i
      }
    }
  }
  throw new Error('Expected }')
}

function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = []
  let depth = 0
  let partStart = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '\\') {
      i++
    } else if (char === '(' || char === '[') {
      depth++
    } else if (char === ')' || char === ']') {
      depth--
    } else if (char === separator && !depth) {
      parts.push(text.slice(partStart, i))
      partStart = i + 1
    }
  }
  parts.push(text.slice(partStart))
  return parts
}

interface SelectorClass {
  name: string // unescaped
  start: number // of the dot
  end: number
  topLevel: boolean // not inside a pseudo-class's parentheses, like :where(.group)
}

/*
The class selectors in one selector, skipping attribute selectors like `[dir=rtl]`.
*/
function getClasses(selector: string): SelectorClass[] {
  const classes: SelectorClass[] = []
  let parenDepth = 0

  for (let i = 0; i < selector.length; i++) {
    const char = selector[i]
    if (char === '\\') {
      i++
    } else if (char === '[') {
      i = findAttributeEnd(selector, i)
    } else if (char === '(') {
      parenDepth++
    } else if (char === ')') {
      parenDepth--
    } else if (char === '.' && /[-_a-zA-Z\\]/.test(selector[i + 1] || '')) {
      let end = i + 1
      while (end < selector.length) {
        if (selector[end] === '\\') {
          end += escapeLength(selector, end)
        } else if (/[-\w]/.test(selector[end])) {
          end++
        } else {
          break
        }
      }
      classes.push({ name: unescapeIdent(selector.slice(i + 1, end)), start: i, end, topLevel: !parenDepth })
      i = end - 1
    }
  }

  return classes
}

function findAttributeEnd(selector: string, i: number): number {
  for (; i < selector.length; i++) {
    if (selector[i] === '\\') {
      i++
    } else if (selector[i] === ']') {
      return i
    }
  }
  return i
}

function renameClasses(selector: string, rename: (className: string) => string, mark = false): string {
  let out = ''
  let cursor = 0
  for (const c of getClasses(selector)) {
    const name = escapeIdent(rename(c.name))
    out += selector.slice(cursor, c.start) + '.' + (mark ? `{{${name}}}` : name)
    cursor = c.end
  }
  return out + selector.slice(cursor)
}

/*
The length of the escape at `i`: a backslash and a character, or a backslash, up to six hex digits
and the space that may end them
*/
function escapeLength(text: string, i: number): number {
  const hex = text.slice(i + 1).match(/^[0-9a-fA-F]{1,6}[ \t\n]?/)
  return hex ? 1 + hex[0].length : 2
}

/*
Escapes a class name for a selector as Tailwind does: a backslash before each character that isn't a
letter, digit, `-` or `_`, and before a leading digit.
*/
export function escapeIdent(name: string): string {
  return name
    .replace(/[^-\w]/g, (char) => '\\' + char)
    .replace(/^(-?)(\d)/, (_, dash, digit) => `${dash}\\3${digit} `)
}
