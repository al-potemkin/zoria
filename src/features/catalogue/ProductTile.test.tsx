import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductDetailDto } from '@/features/product-details/api'
import { useProductDetail } from '@/features/product-details/queries'
import { ProductTile } from '@/features/catalogue/ProductTile'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import { useCartStore } from '@/features/cart/cart-store'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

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
  volumes: [30, 50, 100],
  inStock: true,
}

/** The quick-add reads the product itself; the card only ever has a tile. */
const product = (overrides: Partial<ProductDetailDto> = {}): ProductDetailDto => ({
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  mainImage: 'https://cdn.example/1.jpg',
  gallery: [],
  active: true,
  variants: [
    { sku: 'p1-30', volumeMl: 30, price: 3200, active: true, inStock: true },
    { sku: 'p1-50', volumeMl: 50, price: 4500, active: true, inStock: true },
  ],
  ...overrides,
})

const mockDetail = (state: { data?: ProductDetailDto; isPending?: boolean; error?: unknown } = {}) =>
  detail.mockReturnValue({
    data: state.data,
    isPending: state.isPending ?? false,
    isError: Boolean(state.error),
    error: state.error ?? null,
  } as ReturnType<typeof useProductDetail>)

const renderTile = (value: CatalogueTile) =>
  render(
    <MemoryRouter>
      <ProductTile tile={value} />
    </MemoryRouter>,
  )

/** Resting the pointer on the card is what opens the panel. */
const restOnCard = () => {
  const card = screen.getByRole('link').parentElement as HTMLElement
  fireEvent.pointerEnter(card)
  return card
}

beforeEach(() => {
  detail.mockReset()
  mockDetail({ data: product() })
  useCartStore.setState({ lines: [] })
})

describe('ProductTile', () => {
  it('is one link to the product page', () => {
    renderTile(tile)

    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })

  it('shows brand, name and the «от» price from the backend', () => {
    renderTile(tile)

    expect(screen.getByText('Maison Zoria')).toBeInTheDocument()
    expect(screen.getByText('Écharde')).toBeInTheDocument()
    expect(screen.getByText(textIs(`${strings.catalogue.fromPrice} ${formatPrice(3200)}`))).toBeInTheDocument()
  })

  it('does not list the volumes on the card', () => {
    renderTile(tile)

    // The card names no size: sizes are chosen in the panel under the card, or on the page.
    expect(screen.queryByText(new RegExp(strings.catalogue.ml))).not.toBeInTheDocument()
  })

  it('marks an out-of-stock product but keeps it a working link', () => {
    renderTile({ ...tile, inStock: false })

    expect(screen.getByText(strings.catalogue.inStockPlate)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })

  it('renders no price line when the backend sent no price', () => {
    renderTile({ ...tile, fromPrice: undefined, volumes: [] })

    expect(screen.queryByText(new RegExp(strings.catalogue.fromPrice))).not.toBeInTheDocument()
    expect(screen.getByText('Écharde')).toBeInTheDocument()
  })

  it('alt text carries the product name and the brand', () => {
    renderTile(tile)

    expect(screen.getByRole('img')).toHaveAccessibleName('Écharde, Maison Zoria')
  })
})

describe('ProductTile — quick add under the card', () => {
  it('asks nothing and offers nothing while the pointer is elsewhere', () => {
    renderTile(tile)

    expect(detail).not.toHaveBeenCalled()
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
  })

  it('reads the product once the pointer rests on the card, and offers a size and a button', async () => {
    renderTile(tile)
    restOnCard()

    expect(await screen.findByRole('combobox', { name: new RegExp(strings.product.volumeLabel) })).toBeInTheDocument()
    expect(detail).toHaveBeenCalledWith('p-1')
    expect(screen.getByRole('button', { name: new RegExp(strings.product.add) })).toBeInTheDocument()
  })

  it('puts the size chosen in the panel into the cart, keyed by its SKU', async () => {
    renderTile(tile)
    restOnCard()

    const menu = await screen.findByRole('combobox', { name: new RegExp(strings.product.volumeLabel) })
    fireEvent.change(menu, { target: { value: 'p1-50' } })
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.product.add) }))

    expect(useCartStore.getState().lines).toEqual([
      expect.objectContaining({ sku: 'p1-50', volumeMl: 50, price: 4500, quantity: 1 }),
    ])
  })

  it('writes nothing of the panel for a product that cannot be bought', async () => {
    renderTile({ ...tile, inStock: false })
    const card = screen.getByRole('link').parentElement as HTMLElement
    fireEvent.pointerEnter(card)

    expect(detail).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
  })

  it('leaves the card a working link when the volumes fail to load', async () => {
    mockDetail({ error: new Error('offline') })
    renderTile(tile)
    restOnCard()

    expect(await screen.findByText(strings.catalogue.quickAddFailed)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })
})
