import { parse } from '@babel/parser'

/*
Babel's AST, loosely typed: the build reads only a few node types and checks each one's `type`.
*/
export interface Node {
  type: string
  start: number
  end: number
  [key: string]: any
}

export function parseModule(code: string, jsx: boolean, typescript = true): Node {
  return parse(code, {
    sourceType: 'module',
    plugins: [...(typescript ? ['typescript' as const] : []), ...(jsx ? ['jsx' as const] : [])],
    createParenthesizedExpressions: true, // so `(a || b) as T` keeps its parentheses when the type goes
  }).program as unknown as Node
}

const SKIPPED_KEYS: Record<string, true> = {
  loc: true,
  start: true,
  end: true,
  extra: true,
  leadingComments: true,
  trailingComments: true,
  innerComments: true,
}

/*
Visits every node under `root` in source order. `enter` returning false skips a node's children.
`parents` is the chain from the root to the node's parent.
*/
export function walk(
  root: Node,
  visitors: {
    enter?: (node: Node, parents: Node[]) => boolean | void
    leave?: (node: Node, parents: Node[]) => void
  },
): void {
  const parents: Node[] = []

  function visit(node: Node): void {
    if (visitors.enter && visitors.enter(node, parents) === false) {
      return
    }
    parents.push(node)
    for (const key in node) {
      if (SKIPPED_KEYS[key]) {
        continue
      }
      const value = node[key]
      if (Array.isArray(value)) {
        for (const child of value) {
          if (isNode(child)) {
            visit(child)
          }
        }
      } else if (isNode(value)) {
        visit(value)
      }
    }
    parents.pop()
    if (visitors.leave) {
      visitors.leave(node, parents)
    }
  }

  visit(root)
}

function isNode(value: unknown): value is Node {
  return Boolean(value) && typeof (value as Node).type === 'string' && typeof (value as Node).start === 'number'
}

/*
The identifiers a subtree reads: variables, functions and types, but not property names, object
keys, JSX attribute names or the names it declares.
*/
export function collectReferences(root: Node): Set<string> {
  const names = new Set<string>()

  walk(root, {
    enter(node, parents) {
      const parent = parents[parents.length - 1]

      if (node.type === 'Identifier' || node.type === 'JSXIdentifier') {
        if (parent && !isReference(node, parent)) {
          return
        }
        names.add(node.name)
      }
    },
  })

  return names
}

function isReference(node: Node, parent: Node): boolean {
  switch (parent.type) {
    case 'ObjectProperty':
    case 'ObjectMethod':
    case 'ClassProperty':
    case 'ClassMethod':
      return parent.value === node || (parent.computed && parent.key === node)
    case 'MemberExpression':
    case 'OptionalMemberExpression':
      return parent.object === node || (parent.computed && parent.property === node)
    case 'JSXAttribute':
      return false
    case 'JSXOpeningElement':
    case 'JSXClosingElement':
      return /^[A-Z]/.test(node.name) // a component, not an HTML tag
    case 'JSXMemberExpression':
      return parent.object === node
    case 'VariableDeclarator':
      return parent.init === node
    case 'FunctionDeclaration':
    case 'FunctionExpression':
    case 'ArrowFunctionExpression':
      return parent.body === node
    case 'ImportSpecifier':
    case 'ImportDefaultSpecifier':
    case 'ImportNamespaceSpecifier':
      return false
    case 'TSPropertySignature':
      return parent.key !== node
    case 'TSQualifiedName':
      return parent.left === node
  }
  return true
}
