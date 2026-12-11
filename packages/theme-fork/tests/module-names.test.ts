/*
A css-modules fork's camelCase class names (src/core/module-names.ts)
*/
import { describe, expect, it } from 'vitest'
import { buildModuleNames } from '../src/core/module-names.ts'

function nameOf(className: string): string {
  return buildModuleNames([className], 'classic').get(className)!
}

describe('module names', () => {
  it('names the examples in its comment', () => {
    expect(nameOf('hover:bg-(--fc-classic-muted)')).toBe('hoverBgMuted')
    expect(nameOf('p-0.5')).toBe('p0Dot5')
    expect(nameOf('w-1/2')).toBe('w1Of2')
    expect(nameOf('-mt-1')).toBe('negMt1')
    expect(nameOf('end-[-3px]')).toBe('endNeg3Px')
    expect(nameOf('bg-[var(--fc-classic-strong)]')).toBe('bgStrong')
    expect(nameOf('2xl:p-2')).toBe('x2XlP2')
  })

  it('writes a decimal point as Dot and a slash as Of, so no lowercase letter follows a digit', () => {
    expect(nameOf('text-[0.6875rem]/[1.090909]')).toBe('text0Dot6875Rem1Dot090909')
    expect(nameOf('-translate-x-1/2')).toBe('negTranslateX1Of2')
  })

  it('skips the word var, and only that word', () => {
    expect(nameOf('bg-[linear-gradient(var(--fc-classic-strong),var(--fc-classic-strong))_var(--fc-classic-background)]'))
      .toBe('bgLinearGradientStrongStrongBackground')
    expect(nameOf('[--variant:invar]')).toBe('variantInvar')
    expect(nameOf('text-(--fc-classic-Var)')).toBe('textVar')
  })

  it('keeps a name from starting with a digit', () => {
    expect(nameOf('[0.5px]')).toBe('x0Dot5Px')
  })

  it('names a negative value', () => {
    expect(nameOf('hover:-mt-1')).toBe('hoverNegMt1')
    expect(nameOf('mt-[-1px]')).toBe('mtNeg1Px')
  })

  it('tells clashing names apart by a number, in the order given', () => {
    const names = buildModuleNames(['mt-1', 'hover:bg-(--fc-classic-muted)', 'hover:bg-muted', 'mt-1', 'hover:bg-[var(--fc-classic-muted)]'], 'classic')
    expect([...names]).toEqual([
      ['mt-1', 'mt1'],
      ['hover:bg-(--fc-classic-muted)', 'hoverBgMuted'],
      ['hover:bg-muted', 'hoverBgMuted2'],
      ['hover:bg-[var(--fc-classic-muted)]', 'hoverBgMuted3'],
    ])
  })
})
