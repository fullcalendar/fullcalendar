/*
Gives each `*Content` callback's parameter its type, `(info)` becoming `(info: DayHeaderInfo)`, as
the stock Pulse source already writes its own. For the vanilla source only, after its JSX became h()
calls: a vanilla fork is a plain options object, where a callback's parameter takes its type from
`ContentGenerator`, whose declarations name React's `ReactNode`. In a vanilla app, with no React
types, that's `any`, and a strict project refuses the parameter as implicitly `any`. React's and
Preact's forks pass the callbacks as props, typed by their components, and Vue's and Angular's write
the content as markup.

The types are imported as the theme's own are (read-source.ts's KNOWN_IMPORTS), the scheduler's from
the scheduler's package (the vanilla adapter's `importSources`). The TypeScript strip removes them
again from a JavaScript fork.
*/
import { type Node, parseModule, walk } from './ast.ts'

// each content option's render info, by the option's name
export const CONTENT_INFO_TYPES: Record<string, string> = {
  dayHeaderContent: 'DayHeaderInfo',
  dayCellTopContent: 'DayCellInfo',
  rowEventBeforeContent: 'EventDisplayInfo',
  rowEventAfterContent: 'EventDisplayInfo',
  resourceExpanderContent: 'ResourceExpanderInfo',
}

export function typeContentParams(code: string): string {
  const ast = parseModule(code, false)
  const inserts: [number, string][] = []
  const typeNames = new Set<string>()
  const imported = new Set((ast.body as Node[])
    .filter((statement) => statement.type === 'ImportDeclaration')
    .flatMap((statement) => statement.specifiers.map((specifier: Node) => specifier.local.name)))

  walk(ast, {
    enter(node) {
      if (!/^Object(Property|Method)$/.test(node.type) || node.key.type !== 'Identifier' || !node.key.name.endsWith('Content')) {
        return
      }
      const value: Node = node.type === 'ObjectMethod' ? node : node.value
      if (!/^(ArrowFunctionExpression|FunctionExpression|ObjectMethod)$/.test(value.type)) {
        return
      }
      const untyped = value.params.filter((param: Node) => !param.typeAnnotation)
      if (!untyped.length) {
        return
      }
      const typeName = CONTENT_INFO_TYPES[node.key.name]
      if (!typeName) {
        throw new Error(`${node.key.name}'s parameter can't be typed: content-types.ts's CONTENT_INFO_TYPES has no type for it`)
      }
      // what the stock themes write, `(info) =>`; anything else fails the build rather than being missed
      if (value.params.length !== 1 || untyped[0].type !== 'Identifier' || code[untyped[0].end] !== ')') {
        throw new Error(`${node.key.name}'s parameter can't be typed: content-types.ts takes one plain name, as in \`(info) =>\``)
      }
      inserts.push([untyped[0].end, `: ${typeName}`])
      if (!imported.has(typeName)) {
        typeNames.add(typeName)
      }
    },
  })

  if (!inserts.length) {
    return code
  }
  let typed = code
  for (const [position, text] of inserts.sort((a, b) => b[0] - a[0])) {
    typed = typed.slice(0, position) + text + typed.slice(position)
  }
  if (!typeNames.size) {
    return typed
  }
  // read-source.ts reads only the names of the source's imports, not where they're from
  return `import { ${[...typeNames].sort().join(', ')} } from 'content-types'\n` + typed
}
