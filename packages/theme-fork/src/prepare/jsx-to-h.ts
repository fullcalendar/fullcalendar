/*
Turns a theme source's JSX into `h()` calls, for vanilla forks (FORK-CLI.md, section 2: vanilla writes
its content markup with `h()` from fullcalendar/preact). Runs at build time, and keeps the layout a
person would give the calls: an element on one line stays on one line, and one spread over lines
keeps its attributes and children on the lines they were on.

  <span                          h('span', {
    key={i}                        key: i,
    className="text-xs"            className: 'text-xs',
  >{textPart.value}</span>       }, textPart.value)
*/
import { EditableCode } from '../core/edits.ts'
import { type Node, parseModule, walk } from './ast.ts'

export function jsxToH(source: string): string {
  const ast = parseModule(source, true)
  const s = new EditableCode(source)
  let usesH = false
  let usesFragment = false

  walk(ast, {
    leave(node) {
      if (node.type === 'JSXElement' || node.type === 'JSXFragment') {
        s.overwrite(node.start, node.end, printElement(node))
        usesH = true
        if (node.type === 'JSXFragment') {
          usesFragment = true
        }
      }
    },
  })

  if (usesH) {
    const lastImport = (ast.body as Node[]).filter((statement) => statement.type === 'ImportDeclaration').pop()
    const names = usesFragment ? 'h, Fragment' : 'h'
    if (lastImport) {
      s.prependRight(lastImport.end, `\nimport { ${names} } from 'preact'`)
    } else {
      s.appendLeft(0, `import { ${names} } from 'preact'\n`)
    }
  }

  return s.toString()

  function printElement(node: Node): string {
    const tag = node.type === 'JSXFragment' ? 'Fragment' : printTag(node.openingElement.name)
    const isComponent = node.type === 'JSXFragment' || /^[A-Z]|\./.test(tag) // not an HTML or SVG tag
    const attributes: Node[] = node.type === 'JSXFragment' ? [] : node.openingElement.attributes
    const children = (node.children as Node[]).filter((child) => !isEmptyChild(child))
    const isOneLine = !source.slice(node.start, node.end).includes('\n')

    const props = attributes.length ? printProps(node, attributes, isOneLine) : 'null'
    const args = [isComponent ? tag : quote(tag), props]

    if (!children.length) {
      return `h(${args.join(', ')})`
    }

    const openingEnd = node.type === 'JSXFragment' ? node.openingFragment.end : node.openingElement.end
    const closingStart = node.type === 'JSXFragment' ? node.closingFragment.start : node.closingElement.start
    const childrenOnLines = source.slice(openingEnd, closingStart).includes('\n')

    if (isOneLine || !childrenOnLines) {
      return `h(${[...args, ...children.map(printChild)].join(', ')})`
    }

    const childLines = children.map((child) => lineIndent(child.start) + printChild(child) + ',')
    return `h(${args.join(', ')},\n${childLines.join('\n')}\n${lineIndent(closingStart)})`
  }

  function printProps(node: Node, attributes: Node[], isOneLine: boolean): string {
    const entries = attributes.map(printAttribute)

    if (isOneLine || !source.slice(node.openingElement.start, node.openingElement.end).includes('\n')) {
      return `{ ${entries.join(', ')} }`
    }

    const lines = attributes.map((attribute, i) => lineIndent(attribute.start) + entries[i] + ',')
    return `{\n${lines.join('\n')}\n${lineIndent(node.start)}}`
  }

  function printAttribute(attribute: Node): string {
    if (attribute.type === 'JSXSpreadAttribute') {
      return '...' + s.slice(attribute.argument.start, attribute.argument.end)
    }

    const name = attribute.name.type === 'JSXNamespacedName'
      ? `${attribute.name.namespace.name}:${attribute.name.name.name}`
      : attribute.name.name
    const key = /^[A-Za-z_$][\w$]*$/.test(name) ? name : `'${name}'`
    const value = attribute.value

    if (!value) {
      return `${key}: true`
    }
    if (value.type === 'StringLiteral') {
      return `${key}: ${quote(value.value)}`
    }
    if (value.type === 'JSXExpressionContainer') {
      const expression = s.slice(value.expression.start, value.expression.end)
      return expression === key ? key : `${key}: ${expression}`
    }
    return `${key}: ${s.slice(value.start, value.end)}` // an element as a value
  }

  function printChild(child: Node): string {
    if (child.type === 'JSXText') {
      return quote(cleanJsxText(child.value))
    }
    if (child.type === 'JSXExpressionContainer') {
      return s.slice(child.expression.start, child.expression.end)
    }
    if (child.type === 'JSXSpreadChild') {
      return '...' + s.slice(child.expression.start, child.expression.end)
    }
    return s.slice(child.start, child.end)
  }

  function printTag(name: Node): string {
    if (name.type === 'JSXIdentifier') {
      return name.name
    }
    if (name.type === 'JSXMemberExpression') {
      return source.slice(name.start, name.end)
    }
    throw new Error(`Can't convert the JSX tag ${source.slice(name.start, name.end)}`)
  }

  function lineIndent(pos: number): string {
    const lineStart = source.lastIndexOf('\n', pos - 1) + 1
    return source.slice(lineStart).match(/^[ \t]*/)![0]
  }
}

function isEmptyChild(child: Node): boolean {
  return (child.type === 'JSXText' && !cleanJsxText(child.value)) ||
    (child.type === 'JSXExpressionContainer' && child.expression.type === 'JSXEmptyExpression')
}

/*
JSX's whitespace rules: lines are trimmed, and lines with nothing left are dropped
*/
function cleanJsxText(text: string): string {
  const lines = text.split(/\r\n|\n|\r/)
  let result = ''

  lines.forEach((line, i) => {
    let trimmed = line.replace(/\t/g, ' ')
    if (i > 0) {
      trimmed = trimmed.replace(/^ +/, '')
    }
    if (i < lines.length - 1) {
      trimmed = trimmed.replace(/ +$/, '')
    }
    if (trimmed) {
      result += (result && i > 0 ? ' ' : '') + trimmed
    }
  })

  return result
}

function quote(text: string): string {
  return `'${text.replace(/\\/g, '\\\\').replace(/'/g, '\\\'').replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`
}
