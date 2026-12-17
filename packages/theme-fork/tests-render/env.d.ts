/*
Vite's import.meta.glob, as the render tests call it. Vite comes in through vitest, not as this
package's own dependency, so its `vite/client` types can't be referenced by name
*/
interface ImportMeta {
  glob<T = unknown>(
    pattern: string | string[],
    options: { eager: true, query?: string, import?: string },
  ): Record<string, T>
  glob<T = unknown>(
    pattern: string | string[],
    options?: { eager?: false, query?: string, import?: string },
  ): Record<string, () => Promise<T>>
}
