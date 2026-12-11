/*
The class names of a CSS-module fork: each utility as a camelCase identifier, so the component reads
`styles.hoverBgMuted` rather than `styles['hover:bg-(--fc-classic-muted)']`. A bundler may camel-case a
CSS module's keys (css-loader 7 does by default, unless the app uses named exports), so every name is
one that camel-casing leaves as it is: letters and digits only, starting with a lowercase letter, and
no lowercase letter right after a digit. The theme's own variable prefix is dropped, since every color
comes from it, and so is the word `var`, since it says nothing a variable's name doesn't. The rest of
each word is kept:

- `hover:bg-(--fc-classic-muted)` becomes `hoverBgMuted`
- `p-0.5` becomes `p0Dot5`, and `w-1/2` becomes `w1Of2`
- `-mt-1` becomes `negMt1`, and `end-[-3px]` becomes `endNeg3Px`
- `bg-[var(--fc-classic-strong)]` becomes `bgStrong`
- `2xl:p-2` becomes `x2XlP2`

Two utilities that would get the same name are told apart by a number, in the order given.
*/
export function buildModuleNames(classNames: Iterable<string>, theme: string): Map<string, string> {
  const names = new Map<string, string>()
  const used = new Set<string>()

  for (const className of classNames) {
    if (names.has(className)) {
      continue
    }
    const base = toModuleName(className, theme)
    let name = base
    for (let n = 2; used.has(name); n++) {
      name = base + n
    }
    names.set(className, name)
    used.add(name)
  }

  return names
}

function toModuleName(className: string, theme: string): string {
  const text = className
    .replaceAll(`--fc-${theme}-`, '')
    .replace(/(^|:|\[)-(?=[a-z\d])/g, '$1neg-') // -mt-1, hover:-mt-1, end-[-3px]
  const words = (text.match(/\d+(?:[./]\d+)*|[a-zA-Z]+/g) || []).filter((word) => word !== 'var')

  let name = ''
  for (const word of words) {
    if (/^\d/.test(word)) {
      name += word.replaceAll('.', 'Dot').replaceAll('/', 'Of')
    } else if (!name) {
      name = word[0].toLowerCase() + word.slice(1)
    } else {
      name += word[0].toUpperCase() + word.slice(1)
    }
  }

  if (!name) {
    return 'x'
  }
  return /^\d/.test(name) ? 'x' + name : name
}
