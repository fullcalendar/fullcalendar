import { getWords } from '../core/class-tokens.ts'
import { toTailwind, writeWords } from './class-transforms.ts'
import type { Edit } from '../core/edits.ts'
import { type Node, walk } from './ast.ts'
import type { FoundString } from './class-strings.ts'
import { RecordingCode } from './recording.ts'

/*
The Tailwind transform of a theme's code (class-transforms.ts), worked out on the parsed source, for
the writers to replay its edits (assemble.ts): the reset classes go, and
Classic's size variables become plain utilities (`replacements`). Then the code around a class string
it emptied goes too.
*/
export function getTailwindEdits(
  code: string,
  ast: Node,
  strings: FoundString[],
  transform: { dropResets: boolean, replacements: [string, string][] },
): { edits: Edit[], warnings: string[] } {
  const s = new RecordingCode(code)
  const warnings: string[] = []
  const emptied = new Set<Node>()

  for (const { node, string } of strings) {
    const newWords = getWords(code, string).map((words) => toTailwind(words, transform))
    if (newWords.every((words) => !words.join(' ').trim()) && !string.expressions?.length) {
      emptied.add(node)
    } else {
      writeWords(s, string, newWords)
    }
  }

  removeEmptied(ast, s, emptied, warnings)
  return { edits: s.edits, warnings }
}

/*
Removes the code around class strings that the Tailwind transform emptied, as a person would: an
argument of `joinClassNames()` or a property goes, with its line; `cond && ''` goes with it; and
`cond ? 'a' : ''` becomes `cond && 'a'`. Anything else keeps an empty string, with a warning.
*/
function removeEmptied(ast: Node, s: RecordingCode, emptied: Set<Node>, warnings: string[]): void {
  if (!emptied.size) {
    return
  }

  const isEmpty = (node: Node): boolean => {
    if (emptied.has(node)) {
      return true
    }
    if (node.type === 'LogicalExpression' && node.operator === '&&') {
      return isEmpty(node.right)
    }
    if (node.type === 'ConditionalExpression') {
      return isEmpty(node.consequent) && isEmpty(node.alternate)
    }
    if (node.type === 'ParenthesizedExpression') {
      return isEmpty(node.expression)
    }
    return false
  }

  walk(ast, {
    leave(node, parents) {
      const parent = parents[parents.length - 1]

      if (node.type === 'ConditionalExpression' && !isEmpty(node)) {
        const consequentEmpty = isEmpty(node.consequent)
        const alternateEmpty = isEmpty(node.alternate)
        if (consequentEmpty || alternateEmpty) {
          const test = s.slice(node.test.start, node.test.end)
          const kept = alternateEmpty ? node.consequent : node.alternate
          const condition = alternateEmpty ? wrapForAnd(node.test, test) : negate(node.test, test)
          s.overwrite(node.start, node.end, `${condition} && ${wrapForAnd(kept, s.slice(kept.start, kept.end))}`)
        }
        return
      }

      if (!isEmpty(node) || isEmpty(parent) || (parent.type === 'ConditionalExpression' && parent.test !== node)) {
        return // handled with its parent
      }

      if (isJoinClassNamesCall(parent) && parent.arguments.includes(node)) {
        // MUI joins 'root-reset' with the app's scopeClass. Tailwind only needs the latter.
        const [reset, scope] = parent.arguments
        if (parent.arguments.length === 2 && node === reset && scope.type === 'Identifier' && scope.name === 'scopeClass') {
          s.overwrite(parent.start, parent.end, 'scopeClass')
        } else {
          removeListItem(s, node, parent.arguments)
        }
      } else if (parent.type === 'ObjectProperty' && parent.value === node) {
        const object = parents[parents.length - 2]
        removeListItem(s, parent, object.properties)
      } else if (parent.type === 'JSXAttribute') {
        s.remove(parent.start - 1, parent.end) // with the space before it
      } else {
        s.overwrite(node.start, node.end, '\'\'')
        warnings.push(`Left an empty class string: ${s.original.slice(node.start, node.end)}`)
      }
    },
  })
}

function wrapForAnd(node: Node, text: string): string {
  return needsParensForAnd(node) ? `(${text})` : text
}

function needsParensForAnd(node: Node): boolean {
  return (node.type === 'LogicalExpression' && node.operator !== '&&') ||
    node.type === 'ConditionalExpression' ||
    node.type === 'AssignmentExpression' ||
    node.type === 'SequenceExpression'
}

function negate(node: Node, text: string): string {
  const isSimple = node.type === 'Identifier' || node.type === 'MemberExpression' ||
    node.type === 'OptionalMemberExpression' || node.type === 'CallExpression' ||
    node.type === 'ParenthesizedExpression'
  return isSimple ? `!${text}` : `!(${text})`
}

/*
Removes one item of a comma-separated list. An item on lines of its own goes with those lines and its
comma; an item sharing its line goes with the comma and space that separate it from its neighbor.
*/
function removeListItem(s: RecordingCode, item: Node, items: Node[]): void {
  const code = s.original
  const index = items.indexOf(item)
  let end = item.end
  if (code[end] === ',') {
    end++
  }

  const lineStart = code.lastIndexOf('\n', item.start - 1) + 1
  let lineEnd = code.indexOf('\n', end)
  if (lineEnd === -1) {
    lineEnd = code.length
  }
  const ownsLines = !code.slice(lineStart, item.start).trim() && !code.slice(end, lineEnd).trim()

  if (ownsLines) {
    // Keep the following newline with the next option so its chunk still starts after the comma.
    s.remove(Math.max(0, lineStart - 1), lineEnd)
  } else if (index < items.length - 1) {
    s.remove(item.start, items[index + 1].start)
  } else if (index > 0) {
    s.remove(items[index - 1].end, item.end)
  } else {
    s.remove(item.start, item.end)
  }
}

function isJoinClassNamesCall(node: Node | undefined): boolean {
  return Boolean(node) && node!.type === 'CallExpression' &&
    node!.callee.type === 'Identifier' && node!.callee.name === 'joinClassNames'
}
