import { type Node, parseModule, walk } from './ast.ts'

/*
The stock sources quote most strings with single quotes and some option values with double ones
(`resourceDayHeaderAlign: "center"`). A fork uses single quotes throughout, as most of the source
does. JSX attributes keep theirs, and so does a string with a quote or a backslash in it. Each swap
keeps the string's length, so every position in the code stays where it was.
*/
export function useSingleQuotes(code: string, jsx: boolean): string {
  const ast = parseModule(code, jsx)
  const chars = code.split('')

  walk(ast, {
    enter(node: Node, parents: Node[]) {
      if (node.type === 'ImportDeclaration') {
        return false
      }
      if (node.type === 'StringLiteral' && code[node.start] === '"' && parents[parents.length - 1].type !== 'JSXAttribute') {
        const inside = code.slice(node.start + 1, node.end - 1)
        if (!/['\\]/.test(inside)) {
          chars[node.start] = '\''
          chars[node.end - 1] = '\''
        }
      }
    },
  })

  return chars.join('')
}
