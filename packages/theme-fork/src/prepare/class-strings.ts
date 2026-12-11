import { isClassName } from '../templates/class-name.generated.ts'
import type { ClassString } from '../core/class-strings.ts'
import { type Node, walk } from './ast.ts'

/*
A class string, with its parsed node, for the build's own transforms
*/
export interface FoundString {
  node: Node // StringLiteral or TemplateLiteral
  string: ClassString
}

/*
Every string the build would look in for classes (core/class-tokens.ts): string literals, and
template literals that aren't tagged, outside import and export declarations and object keys, with at
least one class in them. The generator reads a string's words from the code, so a class string can't
have an escape in it.
*/
export function findClassStrings(code: string, ast: Node): FoundString[] {
  const strings: FoundString[] = []

  walk(ast, {
    enter(node, parents) {
      const parent = parents[parents.length - 1]

      if (
        node.type === 'ImportDeclaration' ||
        node.type === 'ExportAllDeclaration' ||
        node.type === 'TSLiteralType' ||
        node.type === 'TaggedTemplateExpression'
      ) {
        return false
      }
      // an MUI `sx` prop holds CSS values, like `display: 'flex'`, never classes. The stock MUI
      // build leaves the files with them alone (rollup-plugins-theming.ts)
      if (node.type === 'JSXAttribute' && node.name.type === 'JSXIdentifier' && node.name.name === 'sx') {
        return false
      }

      let texts: { start: number, end: number, value: string }[]
      let expressions: Node[] | null = null
      if (node.type === 'StringLiteral') {
        if ((parent.type === 'ObjectProperty' || parent.type === 'ObjectMethod') && parent.key === node && !parent.computed) {
          return
        }
        if (parent.type === 'ExportNamedDeclaration') {
          return
        }
        texts = [{ start: node.start + 1, end: node.end - 1, value: node.value }]
      } else if (node.type === 'TemplateLiteral') {
        texts = node.quasis.map((quasi: Node) => ({ start: quasi.start, end: quasi.end, value: quasi.value.cooked }))
        expressions = node.expressions
      } else {
        return
      }

      if (!texts.some((text) => text.value.split(' ').some(isClassName))) {
        return
      }
      for (const text of texts) {
        if (code.slice(text.start, text.end) !== text.value) {
          throw new Error(`A class string with an escape in it: ${code.slice(node.start, node.end)}`)
        }
      }

      const isJoinArgument = parent.type === 'CallExpression' && parent.callee.type === 'Identifier' &&
        parent.callee.name === 'joinClassNames' && parent.arguments.includes(node)
      strings.push({
        node,
        string: {
          start: node.start,
          end: node.end,
          texts: texts.map(({ start, end }) => ({ start, end })),
          expressions: expressions && expressions.map(({ start, end }) => ({ start, end })),
          context: isJoinArgument ? 'join' : parent.type === 'JSXAttribute' ? 'jsx' : null,
        },
      })
    },
  })

  return strings
}
