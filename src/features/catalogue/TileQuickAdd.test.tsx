import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductDetailDto } from '@/features/product-details/api'
import { useProductDetail } from '@/features/product-details/queries'
import { TileQuickAdd } from '@/features/catalogue/TileQuickAdd'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import { strings } from '@/lib/strings'

vi.mock('@/features/product-details/queries', () => ({
  useProductDetail: vi.fn(),
}))

const detail = vi.mocked(useProductDetail)

const tile: CatalogueTile = {
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  image: 'https://cdn.example/1.jpg',
  fromPrice: 3200,
  volumes: [50],
  inStock: true,
}

type Variant = NonNullable<ProductDetailDto['variants']>[number]

const variant = (overrides: Partial<Variant> = {}): Variant => ({
  sku: 'p1-50',
  volumeMl: 50,
  price: 3200,
  active: true,
  inStock: true,
  ...overrides,
})

const product = (variants: Variant[]): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  gallery: [],
  active: true,
  variants,
})

const mockDetail = (variants: Variant[]) =>
  detail.mockReturnValue({
    data: product(variants),
    isPending: false,
    isError: false,
    error: null,
  } as ReturnType<typeof useProductDetail>)

const preview = vi.fn()
const pick = vi.fn()

const show = (variants: Variant[]) => {
  mockDetail(variants)
  render(<TileQuickAdd tile={tile} chosen={null} onPreview={preview} onPick={pick} />)
}

/** The button that is the size choice: it says which size the card is set to. */
const trigger = () =>
  screen.getByRole('button', { name: new RegExp(strings.product.volumeLabel) })
const anyTrigger = () => screen.queryByRole('button', { name: new RegExp(strings.product.volumeLabel) })
const row = (volume: number) => screen.getByRole('option', { name: new RegExp(`^${volume} `) })

beforeEach(() => {
  detail.mockReset()
  preview.mockReset()
  pick.mockReset()
})

describe('TileQuickAdd', () => {
  it('writes the only volume as a fact instead of offering a menu', () => {
    show([variant()])

    expect(screen.getByText('50 ' + strings.catalogue.ml)).toBeInTheDocument()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(anyTrigger()).toBeNull()
    // The button is what the panel exists for, and it is already the right size.
    expect(screen.getByRole('button', { name: new RegExp(strings.product.add) })).toBeEnabled()
  })

  it('offers a menu that opens downwards when there is a real choice to make', () => {
    show([variant(), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])

    // Closed at rest: a row of hovered cards must not become a row of open lists.
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(trigger()).toHaveAccessibleName(`${strings.product.volumeLabel}: 50 мл`)

    fireEvent.click(trigger())

    const list = screen.getByRole('listbox', { name: strings.product.volumeLabel })
    expect(list).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(trigger()).toHaveAttribute('aria-expanded', 'true')
  })

  it('leaves a bought-out size out of the menu and opens on the first one it can ship', () => {
    show([
      variant({ inStock: false }),
      variant({ sku: 'p1-100', volumeMl: 100, price: 5400 }),
      variant({ sku: 'p1-30', volumeMl: 30, price: 2100 }),
    ])
    fireEvent.click(trigger())

    // A size the shop cannot ship is not a row a customer can be offered and then denied.
    expect(screen.queryByText('50 ' + strings.catalogue.ml)).toBeNull()
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      '100 ' + strings.catalogue.ml,
      '30 ' + strings.catalogue.ml,
    ])
    // The menu opens on the first size that can actually be ordered.
    expect(trigger()).toHaveAccessibleName(`${strings.product.volumeLabel}: 100 мл`)
  })

  it('shows the price of the size the pointer is on, and lets go when it leaves', () => {
    show([variant(), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])
    fireEvent.click(trigger())

    fireEvent.pointerEnter(row(100))
    expect(preview).toHaveBeenCalledWith(
      expect.objectContaining({ sku: 'p1-100', price: 5400 }),
    )

    // The pointer moves off the list: the card goes back to the price it had.
    fireEvent.pointerLeave(screen.getByRole('listbox'))
    expect(preview).toHaveBeenLastCalledWith(null)
  })

  it('hands over the size that was chosen and closes the list under the cursor', () => {
    show([variant(), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])
    fireEvent.click(trigger())
    fireEvent.click(row(100))

    // The card decides what a choice means (its own price, its own cart line); the panel
    // reports it and gets out of the way.
    expect(pick).toHaveBeenCalledWith(expect.objectContaining({ sku: 'p1-100', price: 5400 }))
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('offers nothing to refuse, because nothing unbuyable is offered', () => {
    show([
      variant({ inStock: false }),
      variant({ sku: 'p1-100', volumeMl: 100, price: 5400 }),
      variant({ sku: 'p1-30', volumeMl: 30, price: 2100 }),
    ])
    fireEvent.click(trigger())

    // The sold-out size has no row to click, so there is no click to refuse and no list left
    // hanging under a cursor that was chasing it.
    expect(screen.queryByRole('option', { name: /^50 / })).toBeNull()
    expect(pick).not.toHaveBeenCalled()
  })

  it('writes the last size that can be ordered instead of a one-choice menu', () => {
    show([variant({ inStock: false }), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])

    // One size left to choose from is not a choice: it is a fact about the card.
    expect(anyTrigger()).toBeNull()
    expect(screen.getByText('100 ' + strings.catalogue.ml)).toBeInTheDocument()
  })

  it('says there is nothing to order when no size can be bought', () => {
    show([variant({ inStock: false })])

    expect(screen.getByText(strings.catalogue.inStockPlate)).toBeInTheDocument()
    expect(anyTrigger()).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
  })

  // Owner decision (F10b): a product taken off the storefront is not buyable anywhere on it, so
  // a manager who sees the hidden tile is told that — and gets no basket, no menu, no guess.
  it('offers nothing when the product itself is hidden', () => {
    detail.mockReturnValue({
      data: { ...product([variant()]), active: false },
      isPending: false,
      isError: false,
      error: null,
    } as ReturnType<typeof useProductDetail>)
    render(<TileQuickAdd tile={tile} chosen={null} onPreview={preview} onPick={pick} />)

    expect(screen.getByText(strings.common.notOnStorefront)).toBeInTheDocument()
    expect(screen.queryByText(strings.catalogue.quickAddFailed)).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
    expect(pick).not.toHaveBeenCalled()
  })

  it('points at the card below when the product cannot be read', () => {
    detail.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('offline'),
    } as ReturnType<typeof useProductDetail>)
    render(<TileQuickAdd tile={tile} chosen={null} onPreview={preview} onPick={pick} />)

    expect(screen.getByText(strings.catalogue.quickAddFailed)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
  })
})
