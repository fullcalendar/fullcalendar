import { isAbsolute } from 'node:path'

/*
A path as the user typed it, with forward slashes and no trailing one
*/
export function toDisplayPath(path: string): string {
  // a backslash separates directories on Windows only: elsewhere it can be part of a name
  const slashed = process.platform === 'win32' ? path.replace(/\\/g, '/') : path
  if (/^([A-Za-z]:)?\/+$/.test(slashed)) {
    return slashed.replace(/\/+$/, '/') // a root, ex: / or C:/
  }
  return slashed.replace(/\/+$/, '') || '.'
}

export function joinDisplayPath(dir: string, name: string): string {
  return dir === '.' ? name : dir.endsWith('/') ? dir + name : `${dir}/${name}`
}

export function toImportPath(path: string): string {
  return isAbsolute(path) || /^([A-Za-z]:)?\//.test(path) || /^\.\.?\//.test(path) ? path : './' + path
}
