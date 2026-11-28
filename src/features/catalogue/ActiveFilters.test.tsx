import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ActiveFilters } from '@/features/catalogue/ActiveFilters'
import { defaultFilters, type CatalogueFilters } from '@/features/catalogue/filters'
import { strings } from '@/lib/strings'

const group = () => screen.getByRole('group', { name: strings.catalogue.activeFilters })
const tag = (label: string) =>
  screen.getByRole('button', { name: `${strings.catalogue.removeFilter}: ${label}` })

/**
 * A formatted price holds a non-breaking space, which accessible names and `toHaveTextContent`
 * normalise away — so the expected text is written as a pattern with `\s`, the same way the
 * browser tests do it.
 */
const price = (side: 'от' | 'до', value: number) =>
  new RegExp(`${side}\\s${value.toLocaleString('uk-UA').replace(/[\u00a0\u202f]/g, '\\s')}`)
const priceTag = (side: 'от' | 'до', value: number) =>
  screen.getByRole('button', {
    name: new RegExp(`${strings.catalogue.removeFilter}:\\s?${price(side, value).source}`),
  })

const show = (over: Partial<CatalogueFilters>, onToggle = vi.fn(), onChange = vi.fn()) => {
  render(
    <ActiveFilters
      filters={{ ...defaultFilters, ...over }}
      onToggle={onToggle}
      onChange={onChange}
    />,
  )
  return { onToggle, onChange }
}

describe('ActiveFilters', () => {
  it('says nothing when the catalogue is not filtered', () => {
    show({})
    expect(screen.queryByRole('group', { name: strings.catalogue.activeFilters })).toBeNull()
    // Not even an empty container: a heading for no tags would be noise.
    expect(screen.queryByRole('button', { name: /Убрать/ })).toBeNull()
  })

  it('names every chosen value once, in the words the filter lists use', () => {
    show({
      brand: ['Nez Noir'],
      scent: ['WOODY'],
      gender: ['WOMEN'],
      volume: [30, 50],
      priceMin: 1000,
      priceMax: 4000,
      inStock: true,
    })

    expect(group()).toHaveTextContent('Nez Noir')
    expect(group()).toHaveTextContent('Древесные') // not `WOODY`
    expect(group()).toHaveTextContent('Женские') // not `WOMEN`
    expect(group()).toHaveTextContent('30 мл')
    expect(group()).toHaveTextContent('50 мл')
    expect(group()).toHaveTextContent(price('от', 1000))
    expect(group()).toHaveTextContent(price('до', 4000))
    expect(group()).toHaveTextContent(strings.catalogue.groups.inStock)
    expect(screen.getAllByRole('button')).toHaveLength(8)
  })

  it('shows only the half of the price the customer actually set', () => {
    show({ priceMax: 4000 })
    expect(group()).toHaveTextContent(price('до', 4000))
    expect(group()).not.toHaveTextContent(price('от', 1000))
  })

  it('hands a removed value back to the same toggle the checkbox uses', () => {
    const { onToggle, onChange } = show({ brand: ['Nez Noir', 'Chanel'], volume: [30] })

    fireEvent.click(tag('Nez Noir'))
    expect(onToggle).toHaveBeenCalledWith('brand', 'Nez Noir')
    fireEvent.click(tag('30 мл'))
    expect(onToggle).toHaveBeenCalledWith('volume', 30)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('clears a single price or the availability switch through the URL patch', () => {
    const { onChange } = show({ priceMin: 1000, priceMax: 4000, inStock: true })

    fireEvent.click(priceTag('от', 1000))
    expect(onChange).toHaveBeenLastCalledWith({ priceMin: undefined })
    fireEvent.click(priceTag('до', 4000))
    expect(onChange).toHaveBeenLastCalledWith({ priceMax: undefined })
    fireEvent.click(tag(strings.catalogue.groups.inStock))
    expect(onChange).toHaveBeenLastCalledWith({ inStock: false })
  })
})
