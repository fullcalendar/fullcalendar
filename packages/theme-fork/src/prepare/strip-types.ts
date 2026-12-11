import type { EditableCode } from '../core/edits.ts'
import { type Node, walk } from './ast.ts'

/*
TypeScript to JavaScript, as `ts-blank-space` does it: the types are cut out of the source, and
everything else keeps its place and formatting. Unlike ts-blank-space, it removes the types rather
than blanking them, since a person reads the result: `(info: DayCellInfo) =>` becomes `(info) =>`.

It knows only the type syntax the theme sources use, and throws on any other, so a theme can't grow
one that the JavaScript fork would keep.
*/
export function stripTypes(ast: Node, s: EditableCode): void {
  const code = s.original
  const removed = new Set<Node>() // type nodes already cut out with their parent's syntax

  walk(ast, {
    enter(node) {
      if (removed.has(node)) {
        return false
      }
      switch (node.type) {
        case 'TSTypeAnnotation': // `: T` after a variable or parameter
        case 'TSTypeParameterInstantiation':
        case 'TSTypeParameterDeclaration':
          s.remove(node.start, node.end)
          return false

        case 'Identifier':
          if (node.optional) { // `x?: T` or `x?`
            s.remove(node.start + node.name.length, node.typeAnnotation ? node.typeAnnotation.start : node.end)
          }
          return

        case 'ObjectPattern':
        case 'ArrayPattern':
          if (node.optional) {
            throw new Error(`Can't strip an optional destructured parameter: ${code.slice(node.start, node.end)}`)
          }
          return

        case 'TSAsExpression':
        case 'TSSatisfiesExpression': // `x as T`, with the space before `as`
          s.remove(node.expression.end, node.end)
          removed.add(node.typeAnnotation)
          return

        case 'TSNonNullExpression': // `x!`
          s.remove(node.expression.end, node.end)
          return

        case 'TSInterfaceDeclaration':
        case 'TSTypeAliasDeclaration':
        case 'TSDeclareFunction':
          removeStatement(s, node)
          return false

        case 'ImportDeclaration':
          if (node.importKind === 'type') {
            removeStatement(s, node)
          }
          return false
      }

      if (node.type.startsWith('TS')) {
        throw new Error(`Can't strip TypeScript syntax ${node.type}: ${code.slice(node.start, node.end)}`)
      }
    },
  })
}

/*
Removes a statement with its line. tidy() takes out any blank-line run left behind.
*/
export function removeStatement(s: EditableCode, node: Node): void {
  const code = s.original
  const lineStart = code.lastIndexOf('\n', node.start - 1) + 1
  let end = code.indexOf('\n', node.end)
  end = end === -1 ? code.length : end + 1
  s.remove(lineStart, end)
}
