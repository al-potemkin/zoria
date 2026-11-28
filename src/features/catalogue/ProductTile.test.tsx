import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductDetailDto } from '@/features/product-details/api'
import { useProductDetail } from '@/features/product-details/queries'
import { ProductTile } from '@/features/catalogue/ProductTile'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import { volumeLabel } from '@/features/product-details/mappers'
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

const renderTile = (value: CatalogueTile, props: { quickAdd?: boolean; reserveCaptionLines?: boolean } = {}) =>
  render(
    <MemoryRouter>
      <ProductTile tile={value} {...props} />
    </MemoryRouter>,
  )

/** Resting the pointer on the card is what opens the panel. */
const restOnCard = () => {
  const card = screen.getByRole('link').parentElement as HTMLElement
  fireEvent.pointerEnter(card)
  return card
}

/** The size choice of the panel, addressed by the size it is set to. */
const findSizeChoice = () =>
  screen.findByRole('button', { name: new RegExp(`^${strings.product.volumeLabel}`) })

const anySizeChoice = () =>
  screen.queryByRole('button', { name: new RegExp(`^${strings.product.volumeLabel}`) })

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

  it('puts the name on the first caption line and the brand under it', () => {
    renderTile(tile)

    const caption = screen.getByText('Écharde', { exact: true }).closest('p')
    const lines = [...(caption?.querySelectorAll('span') ?? [])].map((line) => line.textContent)
    // Two lines of their own, so every card of a row wears its price on the same height.
    expect(lines).toEqual(['Écharde', 'Maison Zoria'])
  })

  it('does not list the volumes on the card', () => {
    renderTile(tile)

    // The card names no size: sizes are chosen in the panel under the card, or on the page.
    expect(screen.queryByText(new RegExp(strings.catalogue.ml))).not.toBeInTheDocument()
  })

  it('marks an out-of-stock product on its photograph and keeps the card a working link', () => {
    renderTile({ ...tile, inStock: false })

    const plate = screen.getByText(strings.catalogue.inStockPlate)
    // The photograph carries the availability, so the price line gives way to it: the card
    // says «Нет в наличии» once, not once under the name and once again on the picture.
    expect(screen.getAllByText(strings.catalogue.inStockPlate)).toHaveLength(1)
    // It lies over the picture: the box it sits in is the one that holds the photograph.
    expect(plate.parentElement?.contains(screen.getByRole('img'))).toBe(true)
    // The card is one link whose text is replaced by its accessible name, so the name carries
    // the state as well — the plate alone would be a picture of a word.
    expect(screen.getByRole('link')).toHaveAccessibleName(
      `Maison Zoria Écharde, ${strings.catalogue.outOfStockOption}`,
    )
    // And a perfume that cannot be ordered is offered without a price.
    expect(screen.queryByText(new RegExp(strings.catalogue.fromPrice))).not.toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })

  it('names a card that can be bought by nothing but the perfume itself', () => {
    renderTile(tile)

    expect(screen.getByRole('link')).toHaveAccessibleName('Maison Zoria Écharde')
    expect(screen.queryByText(strings.catalogue.inStockPlate)).not.toBeInTheDocument()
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
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(anySizeChoice()).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
  })

  it('reads the product once the pointer rests on the card, and offers a size and a button', async () => {
    renderTile(tile)
    restOnCard()

    expect(await findSizeChoice()).toBeInTheDocument()
    expect(detail).toHaveBeenCalledWith('p-1')
    expect(screen.getByRole('button', { name: new RegExp(strings.product.add) })).toBeInTheDocument()
  })

  it('puts the size chosen in the panel into the cart, keyed by its SKU', async () => {
    renderTile(tile)
    restOnCard()

    fireEvent.click(await screen.findByRole('button', { name: /^Объём/ }))
    fireEvent.click(screen.getByRole('option', { name: /^50 / }))
    fireEvent.click(screen.getByRole('button', { name: new RegExp(strings.product.add) }))

    expect(useCartStore.getState().lines).toEqual([
      expect.objectContaining({ sku: 'p1-50', volumeMl: 50, price: 4500, quantity: 1 }),
    ])
  })

  it('wears the price of the size the menu is looking at', async () => {
    renderTile(tile)
    restOnCard()
    fireEvent.click(await screen.findByRole('button', { name: /^Объём/ }))

    // The card alone promises «от» the cheapest size; a size being looked at has one price.
    fireEvent.pointerEnter(screen.getByRole('option', { name: /^50 / }))
    expect(screen.getByText(textIs(formatPrice(4500)))).toBeInTheDocument()
    expect(screen.queryByText(textIs(`${strings.catalogue.fromPrice} ${formatPrice(3200)}`))).toBeNull()

    // Letting go of the list gives the promise back.
    fireEvent.pointerLeave(screen.getByRole('listbox'))
    expect(
      await screen.findByText(textIs(`${strings.catalogue.fromPrice} ${formatPrice(3200)}`)),
    ).toBeInTheDocument()
  })

  it('keeps the chosen size and its price after the card was left, and finds them again on return', async () => {
    renderTile(tile)
    const card = restOnCard()
    fireEvent.click(await screen.findByRole('button', { name: /^Объём/ }))
    fireEvent.click(screen.getByRole('option', { name: /^50 / }))

    expect(screen.getByText(textIs(formatPrice(4500)))).toBeInTheDocument()

    // A choice is a decision, not a hover (owner request): leaving the card takes the panel
    // away and gives nothing else back — neither the size nor the price it wears.
    fireEvent.pointerLeave(card)
    await new Promise((resolve) => window.setTimeout(resolve, 200))

    expect(screen.getByText(textIs(formatPrice(4500)))).toBeInTheDocument()
    expect(
      screen.queryByText(textIs(`${strings.catalogue.fromPrice} ${formatPrice(3200)}`)),
    ).toBeNull()

    // The panel that comes back stands on the size the customer left it on.
    restOnCard()
    expect(
      await screen.findByRole('button', {
        name: `${strings.product.volumeLabel}: ${volumeLabel(50)}`,
      }),
    ).toBeInTheDocument()
  })

  it('gives up a chosen size the shop can no longer ship and wears the one it can', async () => {
    const view = renderTile(tile)
    restOnCard()
    fireEvent.click(await screen.findByRole('button', { name: /^Объём/ }))
    fireEvent.click(screen.getByRole('option', { name: /^50 / }))
    expect(screen.getByText(textIs(formatPrice(4500)))).toBeInTheDocument()

    // The backend is the one allowed to take the promise away (AGENTS.md §6: it is eventually
    // consistent): the chosen size has been bought out, so the card must stop wearing a price
    // for a size nobody can order.
    mockDetail({
      data: product({
        variants: [
          { sku: 'p1-30', volumeMl: 30, price: 3200, active: true, inStock: true },
          { sku: 'p1-50', volumeMl: 50, price: 4500, active: true, inStock: false },
        ],
      }),
    })
    view.rerender(
      <MemoryRouter>
        <ProductTile tile={tile} />
      </MemoryRouter>,
    )

    await waitFor(() => expect(screen.getByText(textIs(formatPrice(3200)))).toBeInTheDocument())
    expect(screen.queryByText(textIs(formatPrice(4500)))).toBeNull()
    expect(screen.getByText(volumeLabel(30))).toBeInTheDocument()
  })

  it('is only a way to the product where the card is asked to be', async () => {
    renderTile(tile, { quickAdd: false })
    const card = screen.getByRole('link').parentElement as HTMLElement
    fireEvent.pointerEnter(card)

    await new Promise((resolve) => window.setTimeout(resolve, 220))

    expect(detail).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
    expect(anySizeChoice()).toBeNull()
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
