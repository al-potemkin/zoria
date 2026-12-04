import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductsPage } from '@/features/admin/products/ProductsPage'
import type { CatalogItemDto, ProductDto, ProductPageDto } from '@/features/admin/products/api'
import { apiRequest } from '@/lib/api'
import type { ApiRequestOptions } from '@/lib/api'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { normalizeError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

/**
 * The products panel against a mocked **gateway**, not a mocked feature module: the assertions below
 * read paths, methods and bodies (`DELETE /api/products/p-1`, `POST …/activate`, the create body with
 * its numbers), because that is the part of this panel a person cannot see working. The default mock
 * rejects anything unexpected, so an invented endpoint cannot pass unnoticed.
 */
vi.mock('@/lib/api', () => ({ apiRequest: vi.fn() }))

const api = vi.mocked(apiRequest)

const list = vi.fn()
const detail = vi.fn()
const create = vi.fn()
const activate = vi.fn()
const hide = vi.fn()
const update = vi.fn()

const copy = strings.admin.products

/** The wire shape of `CatalogItemResponse`; the spec makes every field optional, so the test does too. */
function catalogueRow(over: CatalogItemDto = {}): CatalogItemDto {
  return {
    id: 'p-1',
    name: 'Ночной ирис',
    brand: 'Zoria',
    gender: 'UNISEX',
    mainImage: 'https://cdn.example/iris.jpg',
    minPrice: 1800,
    volumes: [30, 50],
    inStock: true,
    active: true,
    ...over,
  }
}

function firstPage(content: CatalogItemDto[], over: Partial<ProductPageDto> = {}): ProductPageDto {
  return { content, page: 0, size: 20, totalElements: content.length, totalPages: 1, ...over }
}

/** `GET /api/products/{id}` — what the row reads for the two columns the list does not carry. */
function product(over: Partial<ProductDto> = {}): ProductDto {
  return {
    id: 'p-1',
    name: 'Ночной ирис',
    brand: 'Zoria',
    gender: 'UNISEX',
    scentFamilies: ['FLORAL', 'WOODY'],
    mainImage: 'https://cdn.example/iris.jpg',
    active: true,
    updatedAt: '2026-08-02T10:15:00Z',
    variants: [
      { sku: 'IRIS-30', volumeMl: 30, price: 1800, active: true },
      { sku: 'IRIS-50', volumeMl: 50, price: 2600, active: true },
    ],
    ...over,
  }
}

const PANEL = '/account/manage/products'

function authWith(roles: string[]): AuthValue {
  return {
    status: 'ready',
    configured: true,
    user: { id: 'm-1', roles },
    roles,
    failed: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  }
}

function Address() {
  const { pathname, search } = useLocation()
  return <p data-testid="address">{`${pathname}${search}`}</p>
}

function renderPage(entry = PANEL, roles = ['PRODUCT_MANAGER']) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: 0 } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[entry]}>
      <Address />
      <AuthContext.Provider value={authWith(roles)}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )

  return { client, ...render(<ProductsPage />, { wrapper }) }
}

/** The first page is on screen — every test that is not about loading starts here. */
async function loaded(): Promise<void> {
  await screen.findByText('Ночной ирис')
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name })
const table = (): HTMLElement => screen.getByRole('region', { name: copy.title })

/** The query the last list request carried — 0-based, exactly as it goes over the wire. */
function sentListQuery(): Record<string, unknown> {
  const reads = api.mock.calls.filter(
    ([path, options]) => path === '/api/products' && options?.method === undefined,
  )
  return (reads.at(-1)?.[1]?.query ?? {}) as Record<string, unknown>
}

/** The body the create request carried. */
function sentCreateBody(): Record<string, unknown> {
  const call = api.mock.calls.find(
    ([path, options]) => path === '/api/products' && options?.method === 'POST',
  )
  return (call?.[1]?.body ?? {}) as Record<string, unknown>
}

function openCreateDialog(): void {
  fireEvent.click(button(copy.add))
}

/** A one-line field of the create dialog by its label. */
function field(label: string): HTMLInputElement {
  return screen.getByLabelText(label) as HTMLInputElement
}

/** The description is the form's one `<textarea>`. */
function area(label: string): HTMLTextAreaElement {
  return screen.getByLabelText(label) as HTMLTextAreaElement
}

/** The variant fields of row `index`, inside the dialog. */
function variantField(index: number, which: 'sku' | 'volume' | 'price'): HTMLInputElement {
  const labels = {
    sku: copy.form.variant.sku,
    volume: copy.form.variant.volume,
    price: copy.form.variant.price,
  } as const
  return within(screen.getByRole('dialog')).getAllByLabelText(labels[which])[index] as HTMLInputElement
}

/** Type a whole create form: the required things, one variant. */
function fillRequiredForm(): void {
  fireEvent.input(field(copy.form.name), { target: { value: 'Ночной ирис' } })
  fireEvent.input(field(copy.form.brand), { target: { value: 'Zoria' } })
  fireEvent.input(field(copy.form.mainImage), { target: { value: 'https://cdn.example/iris.jpg' } })
  fireEvent.click(screen.getByRole('checkbox', { name: strings.scents.FLORAL }))
  fireEvent.input(variantField(0, 'sku'), { target: { value: 'IRIS-30' } })
  fireEvent.input(variantField(0, 'volume'), { target: { value: '30' } })
  fireEvent.input(variantField(0, 'price'), { target: { value: '1800' } })
}

async function submitDialog(): Promise<void> {
  fireEvent.click(button(copy.form.submit))
  await waitFor(() => expect(create).toHaveBeenCalled())
}

beforeEach(() => {
  vi.clearAllMocks()

  list.mockResolvedValue(firstPage([catalogueRow()]))
  detail.mockResolvedValue(product())
  create.mockResolvedValue(product({ id: 'p-new', active: false }))
  activate.mockResolvedValue(product({ active: true }))
  hide.mockResolvedValue(undefined)
  update.mockResolvedValue(product({ name: 'Ирис ночной' }))

  api.mockImplementation((path: string, options?: ApiRequestOptions) => {
    if (path === '/api/products' && options?.method === 'POST') return create(path, options)
    if (path === '/api/products') return list(options)
    if (path === '/api/products/p-1/activate') return activate(path, options)
    if (path === '/api/products/p-1' && options?.method === 'DELETE') return hide(path, options)
    // Before the generic one-product read below: same path, different verb, and the verb is the point.
    if (path === '/api/products/p-1' && options?.method === 'PUT') return update(path, options)
    // Every one-product read — the row's own, the card's, and the card the create dialog opens for the
    // product it just saved (`p-new`). Anything else is an endpoint this panel does not have.
    if (/^\/api\/products\/[^/]+$/.test(path)) return detail(path, options)

    return Promise.reject(new Error(`the panel called an endpoint nobody documented: ${path}`))
  })
})

describe('ProductsPage — the table', () => {
  it('names the columns in the order the document gives them', async () => {
    renderPage()
    await loaded()

    const headers = within(table())
      .getAllByRole('columnheader')
      .map((header) => header.textContent)

    expect(headers).toEqual([
      copy.columns.image,
      copy.columns.name,
      copy.columns.brand,
      copy.columns.gender,
      copy.columns.status,
      copy.columns.variants,
      copy.columns.updated,
      copy.columns.actions,
    ])
  })

  /**
   * The `<colgroup>` and the table's `min-w` are one decision, not two: the columns were measured so
   * that the whole table fits a 1 280 px laptop. Widen one of them and the sideways scroll comes back
   * — which is the thing the measures exist to prevent, so it fails here instead.
   */
  it('gives its eight columns exactly the width the table promises', async () => {
    renderPage()
    await loaded()

    const widths = within(table())
      .getAllByRole('columnheader')
      .map((header) => Number(/\[(\d+)px\]/.exec(header.className)?.[1] ?? 0))

    // `getAllByRole('columnheader')` reads the `<th>`s, and the measures live on the `<col>`s; the
    // table's own minimum is read from the wrapper's class list instead.
    const promised = Number(/min-w-\[(\d+)px\]/.exec(table().querySelector('table')?.className ?? '')?.[1])
    const actual = (table().querySelectorAll('col') ?? []).length

    expect(actual).toBe(8)
    expect(promised).toBe(1208)
    expect(
      [...table().querySelectorAll('col')].reduce(
        (sum, col) => sum + Number(/\[(\d+)px\]/.exec(col.className)?.[1] ?? 0),
        0,
      ),
    ).toBe(promised)
    expect(widths).toHaveLength(8)
  })

  it('prints what the list sent and what the row read for itself', async () => {
    renderPage()
    await loaded()

    expect(screen.getByText('Zoria')).toBeTruthy()
    expect(screen.getByText(strings.genders.UNISEX)).toBeTruthy()
    expect(await screen.findByText(formatDateTime('2026-08-02T10:15:00Z'))).toBeTruthy()
  })

  /** `active` is the status. There is no other source and nothing is inferred from `inStock`. */
  it.each([
    { active: true, label: copy.status.active },
    { active: false, label: copy.status.hidden },
    { active: undefined, label: copy.status.unknown },
  ])('reads «$label» from active=$active', async ({ active, label }) => {
    list.mockResolvedValue(firstPage([catalogueRow({ active })]))
    renderPage()
    await loaded()

    // Several cells of an unread row are «—» as well, so the assertion is about the status column
    // existing with this word, not about the word appearing once in the table.
    expect(within(table()).getAllByText(label).length).toBeGreaterThan(0)
  })

  it('asks the product endpoint for the two columns the list does not carry', async () => {
    renderPage()
    await loaded()

    await waitFor(() =>
      expect(api.mock.calls.some(([path, options]) => path === '/api/products/p-1' && options?.method === undefined)).toBe(
        true,
      ),
    )
    expect(await screen.findByText(textIs('2 из 2 активных'))).toBeTruthy()
  })

  /** A variant that did not say whether it is active is not a hidden variant, so no count is made of it. */
  it('shows only the total when the answer did not say which variants are active', async () => {
    detail.mockResolvedValue(
      product({ variants: [{ sku: 'IRIS-30', volumeMl: 30, price: 1800 }] }),
    )
    renderPage()
    await loaded()

    expect(await screen.findByText(textIs('1 шт'))).toBeTruthy()
  })

  /** The row has not been read yet: «—», never a number this app made up. */
  it('prints an em dash where the row read failed', async () => {
    detail.mockRejectedValue(normalizeError(404, {}))
    renderPage()
    await loaded()

    const cells = within(table()).getAllByText(strings.admin.table.notSpecified)
    expect(cells.length).toBeGreaterThanOrEqual(2)
  })

  /** The volumes of the row come from the list itself, under the count, in the order they arrived. */
  it('prints the volumes the list sent in the same cell as the count', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ volumes: [75, 30, 50] })]))
    renderPage()
    await loaded()

    expect(await screen.findByText(textIs('75 / 30 / 50 мл'))).toBeTruthy()
  })

  /** A product the list sent without volumes gets no empty unit line — «мл» over nothing is a claim. */
  it('says nothing about volumes the list did not send', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ volumes: [] })]))
    renderPage()
    await loaded()
    await screen.findByText(textIs('2 из 2 активных'))

    expect(screen.queryByText(/мл$/)).toBeNull()
  })

  /**
   * The document asks that a hidden perfume be *visually* muted, not only captioned «Скрыт»: a manager
   * scanning forty rows reads the shape before the words. A class is the only way to name a look without
   * a browser.
   */
  it('mutes a hidden row and leaves an active one alone', async () => {
    list.mockResolvedValue(
      firstPage([
        catalogueRow({ id: 'p-1', active: true }),
        catalogueRow({ id: 'p-2', name: 'Солёный цикорий', active: false }),
      ]),
    )
    renderPage()
    await loaded()
    await screen.findByText('Солёный цикорий')

    const rows = within(table())
      .getAllByRole('row')
      .slice(1)
    expect(rows[0].className).not.toContain('opacity')
    expect(rows[1].className).toContain('opacity')
  })

  /** `active` never came: nothing is muted, because nothing is known. */
  it('does not mute a row whose state never arrived', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ active: undefined })]))
    renderPage()
    await loaded()

    expect(within(table()).getAllByRole('row')[1].className).not.toContain('opacity')
  })

  /** An empty list is a call to action in the document's words, not a dead end. */
  it('offers the way in when the catalogue is empty', async () => {
    list.mockResolvedValue(firstPage([]))
    renderPage()
    await screen.findByText(copy.empty)

    // The sentence and the control beside it; the header's button is the second of the two.
    expect(screen.getAllByRole('button', { name: copy.add })).toHaveLength(2)

    fireEvent.click(screen.getAllByRole('button', { name: copy.add }).at(-1) as HTMLElement)
    await screen.findByRole('dialog')
  })

  it('asks for the first page without inventing a filter', async () => {
    renderPage()
    await loaded()

    expect(sentListQuery()).toEqual({ page: 0, size: 20 })
  })
})

describe('ProductsPage — hide and activate', () => {
  it('offers «Скрыть» on an active row and asks the row to confirm first', async () => {
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.hide))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(copy.questions.hide)).toBeTruthy()
    expect(hide).not.toHaveBeenCalled()
  })

  it('sends DELETE for that product and nothing else', async () => {
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.hide))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.hide }))

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('/api/products/p-1', expect.objectContaining({ method: 'DELETE' })),
    )
  })

  /** Nothing is written into the row by hand: `204` has no body, so the state on screen is the re-read. */
  it('shows the row as hidden once the list has been read again', async () => {
    list
      .mockResolvedValueOnce(firstPage([catalogueRow()]))
      .mockResolvedValueOnce(firstPage([catalogueRow({ active: false })]))
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.hide))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.hide }))

    expect(await within(table()).findByText(copy.status.hidden)).toBeTruthy()
    expect(screen.getByText(copy.notice.hidden)).toBeTruthy()
  })

  /**
   * Activation asks the same question hiding asks (owner request, 2026-12-04). It used to fire straight
   * from the button, and the test said so; what it now has to say is the rule: the sentence is on the
   * screen and nothing has gone out while it stands, and the request follows the answer.
   */
  it('confirms activation the way it confirms hiding', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ active: false })]))
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.activate))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(copy.questions.activate)).toBeTruthy()
    expect(api).not.toHaveBeenCalledWith('/api/products/p-1/activate', expect.anything())

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.activate }))

    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        '/api/products/p-1/activate',
        expect.objectContaining({ method: 'POST' }),
      ),
    )
    expect(screen.getByText(copy.notice.activated)).toBeTruthy()
  })

  /**
   * The documented `409` of this operation: a perfume with no active variant cannot be shown. The
   * sentence is the one `lib/errors.ts` chose from the snapshot's wording, and it stays.
   */
  it('says why activation failed, on the row it failed for', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ active: false })]))
    activate.mockRejectedValue(normalizeError(409, {}, { conflict: 'productActivate' }))
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.activate))
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.activate }))

    expect(await screen.findByRole('alert')).toHaveTextContent(strings.errors.conflict.productActivate)
  })

  /** A row that did not say whether it is active gets no operation rather than a guess. */
  it('offers no hide/activate button when the row did not say its state', async () => {
    list.mockResolvedValue(firstPage([catalogueRow({ active: undefined })]))
    renderPage()
    await loaded()

    expect(screen.queryByRole('button', { name: copy.actions.hide })).toBeNull()
    expect(screen.queryByRole('button', { name: copy.actions.activate })).toBeNull()
  })
})

describe('ProductsPage — the card', () => {
  it('opens the record behind the row, read-only', async () => {
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.card))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Ночной ирис')).toBeTruthy()
    expect(within(dialog).getByText(copy.form.variant.sku)).toBeTruthy()
    expect(within(dialog).getByText('IRIS-30')).toBeTruthy()
    // «Закрыть», and the way into the edit form — but none of the row's own decisions: a record that
    // can be hidden from inside itself is a second way to change the storefront nobody measured.
    expect(within(dialog).getByRole('button', { name: copy.card.close })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: copy.card.edit })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.actions.hide })).toBeNull()
  })

  it('offers no way into the edit form for a record that does not say which it is', async () => {
    // `PUT /api/products/{id}` needs the id. The snapshot makes every field optional, so a response
    // without one is a response the panel must read and must not act on — the same rule that leaves a
    // row with no `active` without an action button (and, like there, no sentence about why).
    detail.mockResolvedValue(product({ id: undefined }))
    renderPage()
    await loaded()

    fireEvent.click(button(copy.actions.card))

    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: copy.card.close })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.card.edit })).toBeNull()
    expect(api.mock.calls.some(([, options]) => options?.method === 'PUT')).toBe(false)
  })
})

/**
 * `PUT /api/products/{id}` (owner request, 2026-12-04: «Добавь функционал редактирования товара»). The
 * assertions are about the wire, because everything else about this screen a manager can see. What
 * matters is that the body carries the perfume and **not** its volumes — the contract has no variants
 * in this request, and a volume is written through its own two endpoints — and not `active` either,
 * which belongs to «Скрыть» and can answer `409`.
 */
describe('ProductsPage — editing a product', () => {
  const editBody = (): Record<string, unknown> => {
    const call = api.mock.calls.find(
      ([path, options]) => path === '/api/products/p-1' && options?.method === 'PUT',
    )
    return (call?.[1]?.body ?? {}) as Record<string, unknown>
  }

  /** Card → «Изменить товар»: the way in, from the record the manager is already reading. */
  async function openEdit(): Promise<HTMLElement> {
    renderPage()
    await loaded()
    fireEvent.click(button(copy.actions.card))
    const card = await screen.findByRole('dialog')
    fireEvent.click(within(card).getByRole('button', { name: copy.card.edit }))
    return screen.findByRole('dialog', { name: copy.form.editTitle })
  }

  it('opens on the record: the fields already hold what the gateway sent', async () => {
    const dialog = await openEdit()

    expect(field(copy.form.name)).toHaveValue('Ночной ирис')
    expect(field(copy.form.brand)).toHaveValue('Zoria')
    expect(field(copy.form.mainImage)).toHaveValue('https://cdn.example/iris.jpg')
    // The two families the record carries are ticked, and the other twelve are not.
    expect(within(dialog).getByRole('checkbox', { name: strings.scents.FLORAL })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: strings.scents.WOODY })).toBeChecked()
    expect(within(dialog).getByRole('checkbox', { name: strings.scents.AMBER })).not.toBeChecked()
  })

  it('sends the perfume and not its volumes', async () => {
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис ночной' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0]?.[0]).toBe('/api/products/p-1')
    expect(editBody()).toEqual({
      name: 'Ирис ночной',
      brand: 'Zoria',
      gender: 'UNISEX',
      scentFamilies: ['FLORAL', 'WOODY'],
      mainImage: 'https://cdn.example/iris.jpg',
    })
    expect(editBody()).not.toHaveProperty('variants')
    expect(editBody()).not.toHaveProperty('active')
  })

  it('does not offer the volumes for rewriting, and says where they are', async () => {
    const dialog = await openEdit()

    expect(within(dialog).queryByLabelText(copy.form.variant.sku)).toBeNull()
    expect(within(dialog).getByText(copy.form.variantsInCard)).toBeTruthy()
  })

  it('keeps the form and the typed value when the gateway refuses', async () => {
    update.mockRejectedValueOnce(
      normalizeError(400, { errors: [{ field: 'name', message: 'Название уже занято' }] }),
    )
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Два ириса' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(screen.getByText('Название уже занято')).toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: copy.form.editTitle })).toBeTruthy()
    expect(field(copy.form.name)).toHaveValue('Два ириса')
  })

  it('leaves the card underneath, showing the record it was told about', async () => {
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис ночной' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    // The edit form is gone and the card is what is left on screen, saying what just happened. The
    // sentence matters as much as the disappearance: without it the manager cannot tell a saved record
    // from one they only looked at.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: copy.form.editTitle })).toBeNull(),
    )
    const card = screen.getByRole('dialog', { name: 'Ирис ночной' })
    expect(within(card).getByText(copy.notice.updated)).toBeTruthy()
  })
})

describe('ProductsPage — creating a product', () => {
  it('sends the contract body: numbers as numbers, blanks left out', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.input(area(copy.form.description), { target: { value: '' } })
    await submitDialog()

    expect(sentCreateBody()).toEqual({
      name: 'Ночной ирис',
      brand: 'Zoria',
      gender: 'UNISEX',
      scentFamilies: ['FLORAL'],
      mainImage: 'https://cdn.example/iris.jpg',
      variants: [{ sku: 'IRIS-30', volumeMl: 30, price: 1800, active: true }],
    })
  })

  /** The requirement's own list of rules, one click each. */
  it('refuses to send a form with a required field missing', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fireEvent.input(field(copy.form.name), { target: { value: 'Только название' } })
    fireEvent.click(button(copy.form.submit))

    expect(create).not.toHaveBeenCalled()
    expect(await screen.findByText(copy.form.errors.scentsMin)).toBeTruthy()
  })

  /**
   * A volume has no use without an article, and writing one by hand across four fields is how typos are
   * made (owner request, 2026-12-04). The panel writes it — brand, name, volume, in the Latin letters
   * the contract's `pattern` accepts, so a Cyrillic name arrives transliterated rather than rejected.
   */
  it('writes the article from the brand, the name and the volume', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fireEvent.input(field(copy.form.name), { target: { value: 'Ночной ирис' } })
    fireEvent.input(field(copy.form.brand), { target: { value: 'Zoria' } })
    expect(variantField(0, 'sku').value).toBe('Zoria_Nochnoy_iris')

    fireEvent.input(variantField(0, 'volume'), { target: { value: '50' } })
    expect(variantField(0, 'sku').value).toBe('Zoria_Nochnoy_iris_50')
  })

  /** An article is a warehouse label. Once a character is typed into it, the panel has no right to move. */
  it('stops generating the article the moment it is written by hand', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис' } })
    fireEvent.input(field(copy.form.brand), { target: { value: 'Zoria' } })
    fireEvent.input(variantField(0, 'volume'), { target: { value: '50' } })

    fireEvent.input(variantField(0, 'sku'), { target: { value: 'IRIS-50' } })
    fireEvent.input(variantField(0, 'volume'), { target: { value: '30' } })
    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис ночной' } })

    expect(variantField(0, 'sku').value).toBe('IRIS-50')
  })

  /** The `pattern` on `sku` is one of the few rules the contract states; typing is not blocked, the
   * sentence appears under the field and `onSubmit` never runs, so no request leaves. */
  it('refuses a variant whose article is not the contract’s characters', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.input(variantField(0, 'sku'), { target: { value: 'ИРИС 30' } })
    fireEvent.click(button(copy.form.submit))

    expect(create).not.toHaveBeenCalled()
    expect(await screen.findByText(copy.form.errors.skuPattern)).toBeTruthy()
  })

  /** Two volumes of one perfume are two variants; two variants of one volume are a mistake. */
  it('refuses two rows with the same volume, and says which one', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.click(button(copy.form.variantsAdd))
    fireEvent.input(variantField(1, 'sku'), { target: { value: 'IRIS-30-B' } })
    fireEvent.input(variantField(1, 'volume'), { target: { value: '30' } })
    fireEvent.input(variantField(1, 'price'), { target: { value: '2000' } })
    fireEvent.click(button(copy.form.submit))

    expect(create).not.toHaveBeenCalled()
    expect(await screen.findByText(copy.form.errors.duplicateVolume)).toBeTruthy()
  })

  it('sends a second volume as its own variant', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.click(button(copy.form.variantsAdd))
    fireEvent.input(variantField(1, 'sku'), { target: { value: 'IRIS-50' } })
    fireEvent.input(variantField(1, 'volume'), { target: { value: '50' } })
    fireEvent.input(variantField(1, 'price'), { target: { value: '2600' } })
    await submitDialog()

    expect(sentCreateBody().variants).toEqual([
      { sku: 'IRIS-30', volumeMl: 30, price: 1800, active: true },
      { sku: 'IRIS-50', volumeMl: 50, price: 2600, active: true },
    ])
  })

  /**
   * A preview that will not load is a warning, not a wall (requirements, "Product form"): the
   * sentence appears, and the button is still clickable.
   */
  it('warns about a photograph that will not load and lets the manager save anyway', async () => {
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    // The preview is the form's only image; a browser that could not load it fires `error`.
    const preview = screen.getByRole('dialog').querySelector('img')
    expect(preview).not.toBeNull()
    fireEvent.error(preview as HTMLElement)

    expect(await screen.findByText(copy.form.imageWarning)).toBeTruthy()
    expect(button(copy.form.submit)).not.toBeDisabled()
  })

  /** The duplicate the client cannot see — another perfume already owns that article. */
  it('keeps the typed values and says what collided when the gateway answers 409', async () => {
    create.mockRejectedValue(normalizeError(409, {}, { conflict: 'productCreate' }))
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.click(button(copy.form.submit))

    expect(await screen.findByRole('alert')).toHaveTextContent(strings.errors.conflict.productCreate)
    expect(field(copy.form.name).value).toBe('Ночной ирис')
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  /** `400 errors[]` lands where it was aimed, in the spelling of the form rather than of the API. */
  it('puts the gateway’s field messages on the fields they describe', async () => {
    create.mockRejectedValue(
      normalizeError(400, {
        errors: [
          { field: 'brand', message: 'Бренд уже занят' },
          { field: 'variants[0].sku', message: 'Артикул используется' },
        ],
      }),
    )
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.click(button(copy.form.submit))

    expect(await screen.findByText('Бренд уже занят')).toBeTruthy()
    expect(await screen.findByText('Артикул используется')).toBeTruthy()
  })

  /** A message with no field of ours to live on is shown rather than dropped. */
  it('shows a gateway message that has no field here', async () => {
    create.mockRejectedValue(
      normalizeError(400, { errors: [{ field: 'composition.notes', message: 'Неизвестное поле' }] }),
    )
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    fireEvent.click(button(copy.form.submit))

    expect(await screen.findByRole('alert')).toHaveTextContent('composition.notes: Неизвестное поле')
  })

  /**
   * The document's sentence for a save arrives **in the card it opens**, because that is where the
   * manager is already looking; the words are chosen by the `201` body, not by what this UI expects. The
   * hint is a `role="status"` line — a window that opens itself has to speak. */
  it('opens the card of the new product and says there that it is hidden', async () => {
    create.mockResolvedValue(product({ id: 'p-new', active: false }))
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    await submitDialog()

    // The create dialog is gone and the record window is the only one left, reading the new id.
    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(copy.notice.createdHidden)).toBeTruthy()
    expect(within(dialog).getByText('Ночной ирис')).toBeTruthy()
    await waitFor(() =>
      expect(api.mock.calls.some(([path]) => path === '/api/products/p-new')).toBe(true),
    )
  })

  /** The other half of the same rule: if the answer says the product is live, nothing says it is hidden. */
  it('opens the card of a new product the backend kept active without the hidden hint', async () => {
    create.mockResolvedValue(product({ id: 'p-new', active: true }))
    renderPage()
    await loaded()
    openCreateDialog()
    await screen.findByRole('dialog')

    fillRequiredForm()
    await submitDialog()

    const dialog = await screen.findByRole('dialog')
    expect(await within(dialog).findByText(copy.notice.created)).toBeTruthy()
    expect(within(dialog).queryByText(copy.notice.createdHidden)).toBeNull()
  })
})

describe('ProductsPage — the address bar', () => {
  it('keeps the page in the URL so the back button walks out of it', async () => {
    list.mockResolvedValue(firstPage([catalogueRow()], { totalPages: 3, totalElements: 60 }))
    renderPage()
    await loaded()

    fireEvent.click(screen.getByRole('button', { name: strings.admin.table.nextPage }))

    expect(await screen.findByTestId('address')).toHaveTextContent('/account/manage/products?page=2')
    await waitFor(() => expect(sentListQuery()).toEqual({ page: 1, size: 20 }))
  })

  it('reads a page somebody pasted in', async () => {
    list.mockResolvedValue(firstPage([catalogueRow()], { totalPages: 3, totalElements: 60 }))
    renderPage(`${PANEL}?page=2&size=50`)
    await loaded()

    await waitFor(() => expect(sentListQuery()).toEqual({ page: 1, size: 50 }))
  })

  it('refetches when the manager asks', async () => {
    renderPage()
    await loaded()
    const before = list.mock.calls.length

    fireEvent.click(button(strings.admin.refresh))

    await waitFor(() => expect(list.mock.calls.length).toBeGreaterThan(before))
  })
})
