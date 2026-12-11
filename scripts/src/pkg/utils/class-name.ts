/*
Which words in a theme's JS are class names, so the build can rename them to match the renamed
selectors in its theme.css. When a theme uses a utility with a new prefix, such as `z-` or
`leading-`, add the prefix here. Otherwise the class silently has no effect.

@fullcalendar/theme-fork's build copies this file in (scripts/generate-templates.ts), since a fork
has to find the same class names. Keep it free of imports, so the copy stands alone.
*/

export const exactClassNames: { [key: string]: 1 } = {
  'root-reset': 1,
  'button-reset': 1,
  'link-reset': 1,
  'sticky': 1,
}

export const tailwindClassNamePrefixes: { [key: string]: 1 } = {
  mt: 1,
  mb: 1,
  ml: 1,
  mr: 1,
  ms: 1,
  me: 1,
  mx: 1,
  my: 1,
  pt: 1,
  pb: 1,
  pl: 1,
  pr: 1,
  ps: 1,
  pe: 1,
  px: 1,
  py: 1,
  border: 1,
  relative: 1,
  absolute: 1,
  z: 1,
  brightness: 1,
  text: 1,
  size: 1,
  items: 1,
  rounded: 1,
  shadow: 1,
  flex: 1,
  hidden: 1,
  justify: 1,
  grow: 1,
  overflow: 1,
  self: 1,
  shrink: 1,
  whitespace: 1,
  gap: 1,
  group: 1,
  rotate: 1,
  bg: 1,
  inset: 1,
  ring: 1,
  opacity: 1,
  uppercase: 1,
  font: 1,
  outline: 1,
  order: 1,
  italic: 1,
  left: 1,
  right: 1,
  pointer: 1, // for pointer-events
  inline: 1,
  scale: 1,
  leading: 1,
}

export function isClassName(s: string): boolean {
  if (
    s.startsWith('[') ||
    s.startsWith('p-') ||
    s.startsWith('m-') ||
    s.startsWith('-m-') ||
    s.startsWith('w-') ||
    s.startsWith('h-') ||
    s.startsWith('min-w-') ||
    s.startsWith('min-h-') ||
    s.startsWith('max-w-') ||
    s.startsWith('max-h-') ||
    s.startsWith('hover:') ||
    s.startsWith('active:') ||
    s.startsWith('print:') ||
    s.startsWith('last:') ||
    s.startsWith('first:') ||
    s.startsWith('not-') ||
    s.startsWith('focus-visible:') ||
    s.startsWith('start-') ||
    s.startsWith('end-') ||
    s.startsWith('top-') ||
    s.startsWith('bottom-') ||
    s.startsWith('-start-') ||
    s.startsWith('-end-') ||
    s.startsWith('-top-') ||
    s.startsWith('-bottom-')
  ) {
    return true
  }

  if (exactClassNames[s]) {
    return true
  }

  const match = s.match(/^(-)?([a-z]+)/)
  if (match) {
    if (tailwindClassNamePrefixes[match[2]]) {
      return true
    }
  }

  return false
}
