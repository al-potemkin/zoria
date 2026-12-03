import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductDetailDto } from '@/features/product-details/api'
import { ProductPage } from '@/features/product-details/ProductPage'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { useProductDetail } from '@/features/product-details/queries'
import { useCartStore } from '@/features/cart/cart-store'
import { AppError } from '@/lib/errors'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { volumeLabel } from '@/features/product-details/mappers'
import { textIs } from '@/test/queries'

vi.mock('@/features/product-details/queries', () => ({
  useProductDetail: vi.fn(),
}))

const query = vi.mocked(useProductDetail)

const soldOut = { sku: 'p1-30', volumeMl: 30, price: 2100, active: true, inStock: false }
const fifty = { sku: 'p1-50', volumeMl: 50, price: 3400, active: true, inStock: true }
const hundred = { sku: 'p1-100', volumeMl: 100, price: 5400, active: true, inStock: true }

/** The fixture is the gateway's `ProductResponse`: the page maps it, so tests feed the wire shape. */
const product = (overrides: ProductDetailDto = {}): ProductDetailDto => ({
  id: 'p-1',
  name: 'Ночной ирис',
  brand: 'Maison Zoria',
  description: 'Ирис, фиалка, немного ветивера.',
  gender: 'UNISEX',
  scentFamilies: ['FLORAL', 'WOODY'],
  mainImage: 'https://cdn.example/1.jpg',
  gallery: ['https://cdn.example/2.jpg'],
  active: true,
  variants: [soldOut, fifty, hundred],
  ...overrides,
})

/** What the page reads from TanStack Query, in whichever state the test needs. */
function mockQuery(state: {
  data?: ProductDetailDto
  error?: unknown
  isPending?: boolean
  refetch?: () => void
}) {
  query.mockReturnValue({
    data: state.data,
    error: state.error ?? null,
    isPending: state.isPending ?? false,
    isError: Boolean(state.error),
    refetch: state.refetch ?? vi.fn(),
  } as ReturnType<typeof useProductDetail>)
}

/** The page asks the viewer one thing now (Q25): does this token carry PRODUCT_MANAGER. */
function authStub(roles: string[]): AuthValue {
  return {
    status: 'ready',
    configured: true,
    user: roles.length > 0 ? { id: 'sub-1', roles } : null,
    roles,
    failed: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  }
}

function renderPage(route = '/products/p-1', roles: string[] = []) {
  return render(
    <AuthContext.Provider value={authStub(roles)}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path="/products/:id" element={<ProductPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

/** `Intl` groups thousands with a non-breaking space, so plain `getByText` would miss it. */
const amount = (value: number) => textIs(formatPrice(value))
/**
 * The chosen volume is quoted once, as the page price. A chip names its volume in ml only,
 * so a price appearing twice would mean the page contradicts itself somewhere.
 */
const priceIs = (value: number) => expect(screen.getAllByText(amount(value))).toHaveLength(1)
const addButton = () => screen.getByRole('button', { name: new RegExp(strings.product.add) })
/** A volume nobody can order gets no button at all — not a greyed-out one. */
const noAddButton = () =>
  expect(screen.queryByRole('button', { name: new RegExp(strings.product.add) })).toBeNull()
/** Volumes are a menu now: the page asks the platform which size is chosen. */
const volumeMenu = () =>
  screen.getByRole('combobox', { name: new RegExp(strings.product.volumeLabel) })
const chooseVolume = (volume: number) =>
  fireEvent.change(volumeMenu(), { target: { value: `p1-${volume}` } })

beforeEach(() => {
  query.mockReset()
  localStorage.clear()
  useCartStore.setState({ lines: [] })
})

describe('ProductPage', () => {
  it('holds the layout while the product loads', () => {
    mockQuery({ isPending: true })
    renderPage()

    expect(screen.getAllByTestId('skeleton').length).toBeGreaterThan(0)
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('asks for the product named in the URL', async () => {
    mockQuery({ data: product() })
    renderPage('/products/p-42')

    await screen.findByRole('heading', { level: 1, name: 'Ночной ирис' })
    expect(query).toHaveBeenCalledWith('p-42')
  })

  it('shows name, brand, description and translated enum values', async () => {
    mockQuery({ data: product() })
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ночной ирис' })).toBeTruthy()
    expect(screen.getByText('Maison Zoria')).toBeTruthy()
    expect(screen.getByText('Ирис, фиалка, немного ветивера.')).toBeTruthy()
    // Enum values are never shown raw: «UNISEX» and «FLORAL» stay out of the interface.
    expect(screen.getByText('Унисекс')).toBeTruthy()
    expect(screen.getByText('Цветочные, Древесные')).toBeTruthy()
    expect(screen.queryByText('FLORAL')).toBeNull()
  })

  it('preselects the first volume in stock and prices the page with it', async () => {
    mockQuery({ data: product() })
    renderPage()

    await screen.findByText('p1-50')
    priceIs(3400)
    expect(volumeMenu()).toHaveValue('p1-50')
    // A size the shop cannot ship is not a choice, so it is not in the menu at all.
    expect(screen.queryByRole('option', { name: /^30 / })).toBeNull()
    expect(screen.getAllByRole('option')).toHaveLength(2)
  })

  it('follows the volume the catalogue link asked for', async () => {
    mockQuery({ data: product() })
    renderPage('/products/p-1?volume=100')

    await screen.findByText('p1-100')
    priceIs(5400)
    expect(volumeMenu()).toHaveValue('p1-100')
  })

  it('moves the price and the SKU with the chosen volume', async () => {
    mockQuery({ data: product() })
    renderPage()

    await screen.findByText('p1-50')
    chooseVolume(100)

    await waitFor(() => priceIs(5400))
    expect(screen.getByText('p1-100')).toBeTruthy()
    expect(addButton().hasAttribute('disabled')).toBe(false)
  })

  it('offers no menu when every volume is bought out', async () => {
    mockQuery({ data: product({ variants: [soldOut, { ...fifty, inStock: false }] }) })
    renderPage()

    await screen.findByRole('heading', { level: 1, name: 'Ночной ирис' })

    // Nothing to choose means nothing to draw: no menu, and one sentence where it stood.
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.getAllByText(strings.catalogue.inStockPlate)).toHaveLength(1)
    // And the block where a decision would be made is empty of decisions: no button.
    noAddButton()
  })

  it('refuses a link to a volume it cannot ship, and shows one it can', async () => {
    mockQuery({ data: product() })
    renderPage('/products/p-1?volume=30')

    // The link asked for the bought-out size. Showing it would offer a choice the page then
    // has to take away, so the first size that can be ordered is shown instead.
    await screen.findByText('p1-50')
    priceIs(3400)
    expect(volumeMenu()).toHaveValue('p1-50')
    expect(screen.queryByRole('option', { name: /^30 / })).toBeNull()
  })

  it('shows the sizes still on offer and not the ones already bought out', async () => {
    mockQuery({ data: product({ variants: [soldOut, { ...fifty, inStock: false }, hundred] }) })
    renderPage()

    await screen.findByText('p1-100')
    expect(volumeMenu()).toHaveValue('p1-100')
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
      volumeLabel(100),
    ])
    expect(screen.queryByText('p1-30')).toBeNull()
    expect(screen.queryByText('p1-50')).toBeNull()
  })

  it('shows neither a price nor a cart button while nothing is on offer', async () => {
    mockQuery({ data: product({ variants: [{ ...fifty, inStock: false }] }) })
    renderPage()

    await screen.findByText(strings.catalogue.inStockPlate)

    noAddButton()
    // A single size, sold out: the page says so without naming the size it cannot ship.
    expect(screen.queryByText('p1-50')).toBeNull()
    expect(screen.queryByText(amount(3400))).toBeNull()
  })

  it('writes the SKU under the button once the decision is made, without a notice', async () => {
    mockQuery({ data: product() })
    renderPage()

    const sku = await screen.findByText(/^p1-50$/)
    const line = sku.parentElement

    expect(line?.textContent).toBe(`${strings.product.skuLabel}: p1-50`)
    expect(line?.textContent).not.toContain(strings.catalogue.inStockPlate)
    // The code is the receipt, not the warning: press first, then read what was pressed
    // (owner request). Nothing of the offer is hidden under it.
    expect(line?.previousElementSibling?.contains(addButton())).toBe(true)
    expect(line?.nextElementSibling).toBeNull()
  })

  it('puts the description under the press, with no label in front of it', async () => {
    mockQuery({ data: product() })
    renderPage()

    const fields = await screen.findByText('Унисекс')
    const list = fields.closest('dl')
    const description = await screen.findByText('Ирис, фиалка, немного ветивера.')

    // The block of facts is two facts now: the description left it (owner request), and with
    // it went its label — prose on a page of its own needs no caption.
    expect([...(list?.querySelectorAll('dt') ?? [])].map((dt) => dt.textContent)).toEqual([
      'Пол:',
      'Ароматика:',
    ])
    expect(list?.contains(description)).toBe(false)
    expect(screen.queryByText('Описание:')).toBeNull()

    // And it stands after the decision it explains: the button is earlier in the document.
    const button = addButton()
    expect(
      Boolean(button.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true)
  })

  it('adds the selected variant to the cart, keyed by its SKU', async () => {
    mockQuery({ data: product() })
    renderPage()

    const button = await screen.findByRole('button', { name: new RegExp(strings.product.add) })
    chooseVolume(100)
    fireEvent.click(button)

    expect(useCartStore.getState().lines).toEqual([
      {
        sku: 'p1-100',
        productId: 'p-1',
        quantity: 1,
        name: 'Ночной ирис',
        brand: 'Maison Zoria',
        volumeMl: 100,
        price: 5400,
        image: 'https://cdn.example/1.jpg',
      },
    ])
    // No modal: the button itself confirms.
    expect(button.textContent).toContain(strings.product.added)
  })

  it('keeps a product open when nothing is in stock and refuses to add', async () => {
    mockQuery({ data: product({ variants: [{ ...fifty, inStock: false }] }) })
    renderPage()

    expect(await screen.findByRole('heading', { level: 1, name: 'Ночной ирис' })).toBeTruthy()
    // Nothing to press and nothing to pay: the page shows the fact, not a disabled promise.
    noAddButton()
    expect(screen.queryByText(amount(3400))).toBeNull()
    expect(useCartStore.getState().lines).toEqual([])
  })

  it('says there is nothing to choose when the product has no live variants', async () => {
    mockQuery({ data: product({ variants: [{ sku: 'p1-50', active: false, inStock: true }] }) })
    renderPage()

    expect(await screen.findByText(strings.product.noVariants)).toBeTruthy()
    noAddButton()
    // A price is a variant fact; with no variant there is nothing to promise.
    expect(screen.queryByText(amount(3400))).toBeNull()
  })

  it('shows the not-found state when the gateway answers 404', async () => {
    mockQuery({ error: new AppError({ status: 404, message: strings.errors.status[404] }) })
    renderPage()

    expect(await screen.findByRole('heading', { name: strings.product.notFoundTitle })).toBeTruthy()
    expect(screen.getByRole('link', { name: strings.product.toCatalogue }).getAttribute('href')).toBe(
      '/catalogue',
    )
  })

  it('shows a friendly error with a retry for anything else', async () => {
    const refetch = vi.fn()
    mockQuery({
      error: new AppError({ status: 500, message: strings.errors.status[500] }),
      refetch,
    })
    renderPage()

    expect(await screen.findByText(strings.errors.status[500])).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: strings.common.retry }))
    expect(refetch).toHaveBeenCalled()
  })

  it('treats a deactivated product like a missing one', async () => {
    mockQuery({ data: product({ active: false }) })
    renderPage()

    expect(await screen.findByRole('heading', { name: strings.product.notFoundTitle })).toBeTruthy()
  })

  it('opens a hidden product for the product manager the gateway sent it to', async () => {
    // Q25 (owner, 2026-12-02): the re-exported spec says `GET /api/products/{id}` gives an
    // inactive product to a PRODUCT_MANAGER and 404s it for everyone else, so the manager who
    // clicked the hidden tile in the catalogue gets the card, not «Товар не найден».
    mockQuery({ data: product({ active: false }) })
    renderPage('/products/p-1', ['PRODUCT_MANAGER'])

    expect(await screen.findByRole('heading', { level: 1, name: 'Ночной ирис' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: strings.product.notFoundTitle })).toBeNull()

    // …but a hidden product is not buyable from the storefront (owner, 2026-12-02): the page
    // keeps its volumes and prices as information and offers no way into the cart.
    noAddButton()
    expect(screen.getByText(strings.common.notOnStorefront)).toBeTruthy()

    // …and the sentence stands **beside** the article, in the row where the button would have
    // been (owner request): it does not push the code down.
    const skuLine = screen.getByText(/^p1-50$/).parentElement
    expect(skuLine?.parentElement).toBe(
      screen.getByText(strings.common.notOnStorefront).parentElement,
    )
  })

  it('keeps a hidden product hidden from a manager of some other kind', async () => {
    // The one role is the whole rule: a warehouse or an order manager is not told a product
    // exists that the shop has stopped selling.
    mockQuery({ data: product({ active: false }) })
    renderPage('/products/p-1', ['INVENTORY_MANAGER', 'ORDER_MANAGER'])

    expect(await screen.findByRole('heading', { name: strings.product.notFoundTitle })).toBeTruthy()
  })
})

describe('product photographs', () => {
  it('numbers the strip and moves through it with arrows and thumbnails', async () => {
    mockQuery({ data: product() })
    renderPage()

    await screen.findByText(/1 из 2/)

    fireEvent.click(screen.getByRole('button', { name: strings.product.nextPhoto }))
    expect(screen.getByText(/2 из 2/)).toBeTruthy()

    // Wraps around instead of dead-ending.
    fireEvent.click(screen.getByRole('button', { name: strings.product.nextPhoto }))
    expect(screen.getByText(/1 из 2/)).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: strings.product.selectPhoto.replace('{index}', '2') }),
    )
    expect(screen.getByText(/2 из 2/)).toBeTruthy()
  })

  it('moves with the keyboard when the strip has focus', async () => {
    mockQuery({ data: product() })
    renderPage()

    const strip = await screen.findByRole('group', { name: strings.product.photos })
    fireEvent.keyDown(strip, { key: 'ArrowRight' })

    expect(screen.getByText(/2 из 2/)).toBeTruthy()
  })

  it('is a single photograph when the gallery repeats the main one', async () => {
    mockQuery({ data: product({ gallery: ['https://cdn.example/1.jpg'] }) })
    renderPage()

    await screen.findByAltText('Ночной ирис, Maison Zoria')
    expect(screen.queryByRole('button', { name: strings.product.nextPhoto })).toBeNull()
    expect(screen.queryByText(/из/)).toBeNull()
  })

  it('falls back to the shared "no photo" state when the product has no images', async () => {
    mockQuery({ data: product({ mainImage: undefined, gallery: undefined }) })
    renderPage()

    expect(await screen.findByText(strings.catalogue.noImage)).toBeTruthy()
  })
})
