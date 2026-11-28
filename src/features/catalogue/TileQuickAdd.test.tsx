import { render, screen } from '@testing-library/react'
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

const show = (variants: Variant[]) => {
  mockDetail(variants)
  render(<TileQuickAdd tile={tile} />)
}

beforeEach(() => {
  detail.mockReset()
})

describe('TileQuickAdd', () => {
  it('writes the only volume as a fact instead of offering a menu', () => {
    show([variant()])

    expect(screen.getByText('50 ' + strings.catalogue.ml)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    // The button is what the panel exists for, and it is already the right size.
    expect(screen.getByRole('button', { name: new RegExp(strings.product.add) })).toBeEnabled()
  })

  it('offers a menu when there is a real choice to make', () => {
    show([variant(), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])

    const menu = screen.getByRole('combobox', { name: new RegExp(strings.product.volumeLabel) })
    expect(menu).toHaveValue('p1-50')
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('marks a sold-out size in the menu and opens on one that can be ordered', () => {
    show([
      variant({ inStock: false }),
      variant({ sku: 'p1-100', volumeMl: 100, price: 5400 }),
      variant({ sku: 'p1-30', volumeMl: 30, price: 2100 }),
    ])

    const soldOut = screen.getByRole('option', { name: /^50 / })
    expect(soldOut).toBeDisabled()
    expect(soldOut.textContent).toContain(strings.catalogue.outOfStockOption)
    // The menu opens on the first size that can actually be ordered.
    expect(screen.getByRole('combobox')).toHaveValue('p1-100')
  })

  it('writes the last size that can be ordered instead of a one-choice menu', () => {
    show([variant({ inStock: false }), variant({ sku: 'p1-100', volumeMl: 100, price: 5400 })])

    // One size left to choose from is not a choice: it is a fact about the card.
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getByText('100 ' + strings.catalogue.ml)).toBeInTheDocument()
  })

  it('says there is nothing to order when no size can be bought', () => {
    show([variant({ inStock: false })])

    expect(screen.getByText(strings.catalogue.inStockPlate)).toBeInTheDocument()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('points at the card below when the product cannot be read', () => {
    detail.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
      error: new Error('offline'),
    } as ReturnType<typeof useProductDetail>)
    render(<TileQuickAdd tile={tile} />)

    expect(screen.getByText(strings.catalogue.quickAddFailed)).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
