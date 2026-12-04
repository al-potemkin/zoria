import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductCardDialog } from '@/features/admin/products/ProductCardDialog'
import type { ProductDto } from '@/features/admin/products/api'
import { apiRequest } from '@/lib/api'
import type { ApiRequestOptions } from '@/lib/api'
import { normalizeError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/**
 * The two dialogs that write a variant, read from where a manager meets them: the card of a perfume.
 *
 * They are not tested as components but as the contract they carry — the URL the article is put into,
 * the body that goes with it, and the two sentences the requirements say a manager must read before the
 * request goes out (the volume that cannot be moved, the last active variant that would take the product
 * off the shelves). The gateway is mocked, not the feature module, so an invented path cannot pass.
 */
vi.mock('@/lib/api', () => ({ apiRequest: vi.fn() }))

const api = vi.mocked(apiRequest)
const detail = vi.fn()
const patch = vi.fn()
const add = vi.fn()

const form = strings.admin.products.form

function product(over: Partial<ProductDto> = {}): ProductDto {
  return {
    id: 'p-1',
    name: 'Ночной ирис',
    brand: 'Zoria',
    gender: 'UNISEX',
    scentFamilies: ['FLORAL'],
    mainImage: 'https://cdn.example/iris.jpg',
    active: true,
    updatedAt: '2026-08-02T10:15:00Z',
    variants: [
      { sku: 'Zoria_Nochnoy_iris_30', volumeMl: 30, price: 1800, active: true },
      { sku: 'Zoria_Nochnoy_iris_50', volumeMl: 50, price: 2600, active: true },
    ],
    ...over,
  }
}

function renderCard(onClose = vi.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: 0 } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  return { onClose, ...render(<ProductCardDialog productId="p-1" onClose={onClose} />, { wrapper }) }
}

/** The card has arrived with its variants read — every test that is not about loading starts here. */
async function loaded(): Promise<void> {
  await screen.findByText('Zoria_Nochnoy_iris_50')
}

const button = (name: string, n = 0): HTMLElement =>
  screen.getAllByRole('button', { name })[n] as HTMLElement

/** The body of the variant write of this kind, if it happened. */
function sentBody(method: 'PATCH' | 'POST'): Record<string, unknown> | undefined {
  const call = api.mock.calls.find(([, options]) => options?.method === method)
  return call?.[1]?.body as Record<string, unknown> | undefined
}

beforeEach(() => {
  vi.clearAllMocks()

  detail.mockResolvedValue(product())
  patch.mockResolvedValue(product({ variants: [{ sku: 'Zoria_Nochnoy_iris_30', volumeMl: 30, price: 1900, active: true }] }))
  add.mockResolvedValue(
    product({
      variants: [
        { sku: 'Zoria_Nochnoy_iris_30', volumeMl: 30, price: 1800, active: true },
        { sku: 'Zoria_Nochnoy_iris_50', volumeMl: 50, price: 2600, active: true },
        { sku: 'Zoria_Nochnoy_iris_100', volumeMl: 100, price: 3450, active: true },
      ],
    }),
  )

  api.mockImplementation((path: string, options?: ApiRequestOptions) => {
    if (options?.method === 'PATCH') return patch(path, options)
    if (options?.method === 'POST') return add(path, options)
    if (/^\/api\/products\/[^/]+$/.test(path)) return detail(path, options)
    throw new Error(`unexpected request: ${options?.method ?? 'GET'} ${path}`)
  })
})

describe('the product card — the way into a variant', () => {
  it('offers one button per variant and one for a volume that is not there yet', async () => {
    renderCard()
    await loaded()

    expect(screen.getAllByRole('button', { name: strings.admin.products.actions.editVariant })).toHaveLength(2)
    expect(screen.getByRole('button', { name: form.variantsAdd })).toBeTruthy()
  })

  it('names the variant its dialog is about', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(strings.admin.products.actions.editVariant, 1))

    const dialog = await screen.findByRole('dialog', { name: form.variantEdit.title })
    // The article is the title's companion (see `ConfirmDialog`'s `titleNote`), not a paragraph inside.
    expect(within(dialog).getByRole('heading', { name: new RegExp(form.variantEdit.title) })).toBeTruthy()
    expect(dialog.textContent).toContain('Zoria_Nochnoy_iris_50')
  })
})

describe('the variant dialog — changing one', () => {
  it('sends the price and the flag, and nothing else, to the article’s own address', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(strings.admin.products.actions.editVariant))
    const dialog = await screen.findByRole('dialog', { name: form.variantEdit.title })

    // The price arrives as it stands, so the manager edits a number rather than writes one again.
    const price = within(dialog).getByLabelText(form.variant.price) as HTMLInputElement
    expect(price.value).toBe('1800')
    fireEvent.input(price, { target: { value: '1900' } })

    fireEvent.click(within(dialog).getByRole('button', { name: form.variantEdit.confirm }))

    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(
        '/api/products/p-1/variants/Zoria_Nochnoy_iris_30',
        expect.objectContaining({ method: 'PATCH' }),
      ),
    )
    // `UpdateVariantRequest` has two fields. Sending the volume or the article would be this panel
    // inventing a contract, and the article is already in the path.
    expect(sentBody('PATCH')).toEqual({ price: 1900, active: true })
  })

  it('keeps a comma as the decimal separator the manager typed', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(strings.admin.products.actions.editVariant))
    const dialog = await screen.findByRole('dialog', { name: form.variantEdit.title })
    const price = within(dialog).getByLabelText(form.variant.price) as HTMLInputElement

    fireEvent.input(price, { target: { value: '1800,50' } })
    fireEvent.click(within(dialog).getByRole('button', { name: form.variantEdit.confirm }))

    await waitFor(() => expect(sentBody('PATCH')?.price).toBe(1800.5))
  })

  /** The requirements' own rule: switching off the last active variant hides the product. */
  it('warns while the box still holds the last active variant', async () => {
    detail.mockResolvedValue(product({ variants: [{ sku: 'Zoria_Nochnoy_iris_30', volumeMl: 30, price: 1800, active: true }] }))
    renderCard()
    await screen.findByText('Zoria_Nochnoy_iris_30')

    fireEvent.click(button(strings.admin.products.actions.editVariant))
    const dialog = await screen.findByRole('dialog', { name: form.variantEdit.title })

    // Said before the click, in the place the manager is already reading — the field's own note.
    expect(screen.queryByText(form.variantEdit.lastActive)).toBeNull()
    fireEvent.click(within(dialog).getByLabelText(form.variant.active))

    expect(await screen.findByRole('status')).toHaveTextContent(form.variantEdit.lastActive)
    // …and the request the warning is about still needs the answer.
    expect(patch).not.toHaveBeenCalled()
  })

  it('keeps the dialog open with the backend’s sentence when the write fails', async () => {
    patch.mockRejectedValue(normalizeError(409, {}))
    renderCard()
    await loaded()

    fireEvent.click(button(strings.admin.products.actions.editVariant))
    const dialog = await screen.findByRole('dialog', { name: form.variantEdit.title })
    const price = within(dialog).getByLabelText(form.variant.price) as HTMLInputElement
    fireEvent.input(price, { target: { value: '1900' } })
    fireEvent.click(within(dialog).getByRole('button', { name: form.variantEdit.confirm }))

    expect(await within(dialog).findByRole('alert')).toBeTruthy()
    // The number the manager typed is still there: a failed write is not a reason to retype it.
    expect(price.value).toBe('1900')
  })
})

describe('the variant dialog — adding one', () => {
  it('writes the article from the brand, the name and the volume as they are typed', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(form.variantsAdd))
    const dialog = await screen.findByRole('dialog', { name: form.variantAdd.title })
    const sku = within(dialog).getByLabelText(form.variant.sku) as HTMLInputElement
    const volume = within(dialog).getByLabelText(form.variant.volume) as HTMLInputElement

    // The perfume already knows its brand and its name, so the article is half-written before the
    // manager touches anything; only the volume is missing.
    expect(sku.value).toBe('Zoria_Nochnoy_iris')
    fireEvent.input(volume, { target: { value: '100' } })

    await waitFor(() => expect(sku.value).toBe('Zoria_Nochnoy_iris_100'))
  })

  it('stops generating the article the moment it is written by hand', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(form.variantsAdd))
    const dialog = await screen.findByRole('dialog', { name: form.variantAdd.title })
    const sku = within(dialog).getByLabelText(form.variant.sku) as HTMLInputElement
    const volume = within(dialog).getByLabelText(form.variant.volume) as HTMLInputElement

    fireEvent.input(volume, { target: { value: '100' } })
    await waitFor(() => expect(sku.value).toBe('Zoria_Nochnoy_iris_100'))

    fireEvent.input(sku, { target: { value: 'IRIS-100' } })
    fireEvent.input(volume, { target: { value: '75' } })

    // A label may already be printed with the article that was in it.
    expect(sku.value).toBe('IRIS-100')
  })

  it('sends the four fields the contract has and puts the answer on the screen', async () => {
    const onClose = vi.fn()
    renderCard(onClose)
    await loaded()

    fireEvent.click(button(form.variantsAdd))
    const dialog = await screen.findByRole('dialog', { name: form.variantAdd.title })

    fireEvent.input(within(dialog).getByLabelText(form.variant.volume), { target: { value: '100' } })
    fireEvent.input(within(dialog).getByLabelText(form.variant.price), { target: { value: '3450' } })
    fireEvent.click(within(dialog).getByRole('button', { name: form.variantAdd.confirm }))

    await waitFor(() =>
      expect(add).toHaveBeenCalledWith(
        '/api/products/p-1/variants',
        expect.objectContaining({ method: 'POST' }),
      ),
    )
    expect(sentBody('POST')).toEqual({
      sku: 'Zoria_Nochnoy_iris_100',
      volumeMl: 100,
      price: 3450,
      active: true,
    })

    // The write answers with the whole product, and that answer is what the card shows next: the
    // manager sees the volume they added without closing the card and opening it again.
    expect(await screen.findByText('Zoria_Nochnoy_iris_100')).toBeTruthy()
    // …and the dialog steps aside on its own: the manager stays where they were, with the new row open.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: form.variantAdd.title })).toBeNull(),
    )
    expect(onClose).not.toHaveBeenCalled()
  })

  /** A second variant of a volume the perfume already sells is the `409` this operation has. */
  it('refuses a volume the perfume already has, without asking the gateway', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(form.variantsAdd))
    const dialog = await screen.findByRole('dialog', { name: form.variantAdd.title })

    fireEvent.input(within(dialog).getByLabelText(form.variant.volume), { target: { value: '30' } })
    fireEvent.input(within(dialog).getByLabelText(form.variant.price), { target: { value: '1800' } })
    fireEvent.click(within(dialog).getByRole('button', { name: form.variantAdd.confirm }))

    expect(await screen.findByText(form.errors.duplicateVolume)).toBeTruthy()
    expect(add).not.toHaveBeenCalled()
  })

  it('says what the new variant does not have yet: stock', async () => {
    renderCard()
    await loaded()

    fireEvent.click(button(form.variantsAdd))
    const dialog = await screen.findByRole('dialog', { name: form.variantAdd.title })

    expect(within(dialog).getByText(form.variantAdd.stockHint)).toBeTruthy()
  })
})
