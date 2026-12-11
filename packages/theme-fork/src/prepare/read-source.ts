import type {
  ButtonIcon,
  SourceImport,
  PluginParts,
  PluginSection,
  PropChunk,
  TopLevelDecl,
} from './theme-source.ts'
import { SCHEDULER_KEY_RE } from './theme-source.ts'
import { type Node, collectReferences } from './ast.ts'

/*
Reads a theme source's parsed code: its imports, its top-level consts and functions, and the
`export default {…}` plugin, by position (theme-source.ts)
*/
export interface SourceParts {
  imports: SourceImport[]
  decls: TopLevelDecl[]
  plugin: PluginParts
  // the parsed properties, for the build's own checks
  buttonNodes: Node[]
}

/*
Every name a theme source may import, and whether it's a type. The stock sources import types without
`import type`, and a JavaScript fork must leave the types out, so a theme that imports a new name fails
here until it's added.
*/
const KNOWN_IMPORTS: Record<string, 'type' | 'value'> = {
  PluginInput: 'type',
  CalendarOptions: 'type',
  ViewOptions: 'type',
  DayHeaderInfo: 'type',
  DayCellInfo: 'type',
  EventDisplayInfo: 'type', // content-types.ts's, in the vanilla source
  ResourceExpanderInfo: 'type',
  joinClassNames: 'value',
  h: 'value', // vanilla's sources, after their JSX becomes h() calls
  Fragment: 'value',
}

/*
`fragmentStart` is where a content fragment's script starts, when one is appended to the source
*/
export function readSourceParts(code: string, ast: Node, fragmentStart = code.length): SourceParts {
  const imports: SourceImport[] = []
  const decls: TopLevelDecl[] = []
  let plugin: { parts: PluginParts, buttonNodes: Node[] } | null = null
  let prevEnd = 0

  for (const statement of ast.body as Node[]) {
    const chunkStart = prevEnd
    prevEnd = statement.end

    if (statement.type === 'ImportDeclaration') {
      for (const specifier of statement.specifiers) {
        if (specifier.type !== 'ImportSpecifier') {
          throw new Error(`Unexpected import: ${code.slice(statement.start, statement.end)}`)
        }
        const name = specifier.imported.name
        if (!KNOWN_IMPORTS[name]) {
          throw new Error(`The theme source imports ${name}, which read-source.ts's KNOWN_IMPORTS doesn't list`)
        }
        imports.push({ local: specifier.local.name, name, isType: KNOWN_IMPORTS[name] === 'type' })
      }
    } else if (statement.type === 'ExportDefaultDeclaration') {
      plugin = readPlugin(code, statement)
    } else if (statement.type === 'VariableDeclaration' && statement.declarations.length === 1) {
      decls.push({
        name: statement.declarations[0].id.name,
        chunkStart,
        start: statement.start,
        end: statement.end,
        refs: [...collectReferences(statement)],
        afterPlugin: Boolean(plugin),
        inFragment: statement.start >= fragmentStart,
      })
    } else if (statement.type === 'FunctionDeclaration') {
      decls.push({
        name: statement.id.name,
        chunkStart,
        start: statement.start,
        end: statement.end,
        refs: [...collectReferences(statement)],
        afterPlugin: Boolean(plugin),
        inFragment: statement.start >= fragmentStart,
      })
    } else {
      throw new Error(`Unexpected top-level statement: ${code.slice(statement.start, statement.end)}`)
    }
  }

  if (!plugin) {
    throw new Error('The theme source has no `export default` plugin')
  }

  return { imports, decls, plugin: plugin.parts, buttonNodes: plugin.buttonNodes }
}

function readPlugin(code: string, statement: Node): { parts: PluginParts, buttonNodes: Node[] } {
  let object = statement.declaration
  while (object.type === 'TSAsExpression' || object.type === 'TSSatisfiesExpression') {
    object = object.expression
  }
  if (object.type !== 'ObjectExpression') {
    throw new Error('The theme source\'s default export isn\'t an object')
  }

  let name = ''
  let optionDefaults: { section: PluginSection, nodes: Node[] } | null = null
  let views: { section: PluginSection, nodes: Node[] } | null = null

  for (const property of object.properties as Node[]) {
    const key = getKey(property)
    if (key === 'name') {
      name = property.value.value
    } else if (key === 'optionDefaults') {
      optionDefaults = readSection(code, property)
    } else if (key === 'views') {
      views = readSection(code, property)
    } else {
      throw new Error(`Unexpected plugin property: ${key}`)
    }
  }

  const buttons = optionDefaults ? readButtonIcons(optionDefaults.nodes) : { icons: [], nodes: [] }
  return {
    parts: {
      name,
      optionDefaults: optionDefaults && optionDefaults.section,
      views: views && views.section,
      buttons: buttons.icons,
    },
    buttonNodes: buttons.nodes,
  }
}

function readButtonIcons(propNodes: Node[]): { icons: ButtonIcon[], nodes: Node[] } {
  const buttons = propNodes.find((node) => node.type !== 'SpreadElement' && getKey(node) === 'buttons')
  const icons: ButtonIcon[] = []
  const nodes: Node[] = []
  if (buttons) {
    for (const property of buttons.value.properties as Node[]) {
      const iconContent = (property.value.properties as Node[]).find((node) => getKey(node) === 'iconContent')
      if (iconContent) {
        icons.push({
          name: getKey(property),
          value: range(property.value),
          iconContent: range(iconContent),
          iconValue: range(iconContent.value),
        })
        nodes.push(property)
      }
    }
  }
  return { icons, nodes }
}

function range(node: Node): { start: number, end: number } {
  return { start: node.start, end: node.end }
}

function readSection(code: string, property: Node): { section: PluginSection, nodes: Node[] } {
  const isOptionDefaults = getKey(property) === 'optionDefaults'
  const object = property.value
  if (object.type !== 'ObjectExpression') {
    throw new Error(`Expected an object for ${getKey(property)}`)
  }

  const nodes = object.properties as Node[]
  const props: PropChunk[] = nodes.map((node, i, all) => {
    const key = node.type === 'SpreadElement' ? '' : getKey(node)
    const chunkStart = i ? afterComma(code, all[i - 1].end) : object.start + 1
    const prop: PropChunk = {
      key,
      node: node.type === 'ObjectProperty' ? { start: node.start, key: range(node.key), value: range(node.value) } : null,
      chunkStart,
      chunkEnd: afterComma(code, node.end),
      refs: [...collectReferences(node)],
      isScheduler: SCHEDULER_KEY_RE.test(key), // a view's name, or an option's
      isContent: /Content$/.test(key),
    }
    if (isOptionDefaults && key === 'buttons' && node.value?.type === 'ObjectExpression') {
      prop.refsWithoutIcons = [...getButtonRefsWithoutIcons(node)]
    }
    return prop
  })

  return { section: { object: range(object), props }, nodes }
}

function getButtonRefsWithoutIcons(node: Node): Set<string> {
  const refs = new Set<string>()
  for (const button of node.value.properties as Node[]) {
    for (const property of button.value.properties as Node[]) {
      if (getKey(property) !== 'iconContent') {
        for (const name of collectReferences(property)) {
          refs.add(name)
        }
      }
    }
  }
  return refs
}

function getKey(property: Node): string {
  if (property.computed) {
    throw new Error('Unexpected computed key')
  }
  return property.key.type === 'Identifier' ? property.key.name : property.key.value
}



function afterComma(code: string, end: number): number {
  return code[end] === ',' ? end + 1 : end
}
