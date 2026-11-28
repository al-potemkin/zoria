import { describe, expect, it } from 'vitest'
import { genderLabel, labelFor, scentLabel } from '@/lib/labels'
import { strings } from '@/lib/strings'

describe('labelFor', () => {
  it('translates a value the contract documents', () => {
    expect(labelFor(strings.genders, 'WOMEN')).toBe('Женские')
    expect(labelFor(strings.scents, 'WOODY')).toBe('Древесные')
  })

  it('renders a value it does not know instead of inventing or hiding one', () => {
    expect(labelFor(strings.genders, 'UNISEX_NEW')).toBe('UNISEX_NEW')
    expect(labelFor(strings.scents, '')).toBe('')
  })

  it('exposes gender and scent lookups', () => {
    expect(genderLabel('MEN')).toBe('Мужские')
    expect(scentLabel('AMBER')).toBe('Амбровые')
  })
})
