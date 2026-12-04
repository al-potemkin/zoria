import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { StockPage } from '@/features/admin/stock/StockPage'
import type { StockItemDto, StockPageDto } from '@/features/admin/stock/api'
import { apiRequest } from '@/lib/api'
import type { ApiRequestOptions } from "@/lib/api"
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { normalizeError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

/**
 * The warehouse panel against a mocked **gateway**, not a mocked feature module: the assertions
 * below read paths, methods and bodies (`/api/inventory/stock/{sku}/on-hand`, `PUT`, `{onHand}`),
 * so a test here fails if the wire shape drifts — which is the only thing a panel like this can
 * actually get wrong. The default mock rejects anything unexpected, so an invented endpoint cannot
 * pass unnoticed.
 */
vi.mock('@/lib/api', () => ({ apiRequest: vi.fn() }))

const api = vi.mocked(apiRequest)

/** One spy per operation, so a test can say which call it is configuring. */
const list = vi.fn()
const receipts = vi.fn()
const onHandWrite = vi.fn()
const productRead = vi.fn()

/** The wire shape of `StockItemResponse`; every field is optional in the contract. */
const position = (over: StockItemDto = {}): StockItemDto => ({
  sku: 'DIOR-SAUV-100',
  productId: 'p-1',
  onHand: 40,
  reserved: 5,
  available: 35,
  updatedAt: '2026-12-02T10:15:00Z',
  ...over,
})

const firstPage = (content: StockItemDto[], over: Partial<StockPageDto> = {}): StockPageDto => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: 1,
  ...over,
})

const PANEL = '/account/manage/stock'
const SKU_PATH = '/api/inventory/stock/DIOR-SAUV-100'

const auth: AuthValue = {
  status: 'ready',
  configured: true,
  user: { id: 'm-1', roles: ['INVENTORY_MANAGER'] },
  roles: ['INVENTORY_MANAGER'],
  failed: false,
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}

/** The address bar as text: «page=2» in the URL is an acceptance criterion, not a detail. */
function Address() {
  const { pathname, search } = useLocation()
  return <p data-testid="address">{`${pathname}${search}`}</p>
}

function renderPage(entry = PANEL) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: 0 } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter initialEntries={[entry]}>
      <Address />
      <AuthContext.Provider value={auth}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )

  return { client, ...render(<StockPage />, { wrapper }) }
}

/** The first page is on screen — every test that is not about loading starts from here. */
async function loaded(): Promise<void> {
  await screen.findByText('DIOR-SAUV-100')
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name })
const field = (label: string): HTMLInputElement => screen.getByLabelText(label) as HTMLInputElement

/** The table alone — the dialog quotes the same numbers, and "the row did not change" must not
    match the copy inside the dialog. */
const tableRegion = (): HTMLElement => screen.getByRole('region', { name: strings.admin.stock.title })

/** The query the last list request carried — 0-based, exactly as it goes over the wire. */
function sentListQuery(): Record<string, unknown> {
  const call = api.mock.calls.filter(([path]) => path === '/api/inventory/stock').at(-1)
  return (call?.[1] as ApiRequestOptions | undefined)?.query as Record<string, unknown>
}

async function openDialog(action: 'receive' | 'setOnHand'): Promise<void> {
  fireEvent.click(button(strings.admin.stock.actions[action]))
  await screen.findByRole('dialog')
}

beforeEach(() => {
  vi.clearAllMocks()

  list.mockResolvedValue(firstPage([position()]))
  receipts.mockResolvedValue(position({ onHand: 90, available: 85 }))
  onHandWrite.mockResolvedValue(position({ onHand: 10, available: 5 }))
  productRead.mockResolvedValue({ id: 'p-1', name: 'Ночной ирис' })

  api.mockImplementation((path: string, options?: ApiRequestOptions) => {
    if (path === '/api/inventory/stock') return list(options)
    if (path === `${SKU_PATH}/receipts`) return receipts(path, options)
    if (path === `${SKU_PATH}/on-hand`) return onHandWrite(path, options)
    if (path === '/api/products/p-1') return productRead(path, options)

    return Promise.reject(new Error(`the panel called an endpoint nobody documented: ${path}`))
  })
})

describe('StockPage — the table', () => {
  it('prints the numbers the backend sent, with the name the catalogue adds', async () => {
    renderPage()
    await loaded()

    expect(screen.getByText('DIOR-SAUV-100')).toBeTruthy()
    expect(await screen.findByText('Ночной ирис')).toBeTruthy()
    expect(screen.getByText('p-1')).toBeTruthy()
    expect(screen.getByText(textIs('40'))).toBeTruthy()
    expect(screen.getByText(textIs('5'))).toBeTruthy()
    expect(screen.getByText(textIs('35'))).toBeTruthy()
    expect(screen.getByText(formatDateTime('2026-12-02T10:15:00Z'))).toBeTruthy()
  })

  /** Only the filters the manager actually set are sent, and `page` counts from zero. */
  it('asks for the first page without inventing a filter', async () => {
    renderPage()
    await loaded()

    expect(sentListQuery()).toEqual({ page: 0, size: 20 })
  })

  /** `available: 0` is a state a screen reader must hear, not a colour to notice. */
  it('says «Нет в наличии» in words when nothing is available', async () => {
    list.mockResolvedValue(firstPage([position({ available: 0 })]))
    renderPage()
    await loaded()

    expect(screen.getByText(strings.admin.stock.outOfStock)).toBeTruthy()
  })

  /**
   * A hidden product answers `404` to the catalogue read of anybody without the PRODUCT_MANAGER
   * role. That is expected: the row keeps working on `sku` and `productId`, and the panel does not
   * make a scene about it (requirements, "Stock Panel").
   */
  it('keeps the row when the name cannot be read', async () => {
    productRead.mockRejectedValue(normalizeError(404, {}))
    renderPage()
    await loaded()

    expect(screen.getByText('p-1')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  /**
   * The name in the row is the way to the perfume (owner request, 2026-12-02) — a link, not a
   * whole clickable row, because the row already answers two other clicks.
   */
  it('takes the manager to the product page from the name in the row', async () => {
    renderPage()
    await loaded()

    const link = await screen.findByRole('link', { name: 'Ночной ирис' })
    expect(link.getAttribute('href')).toBe('/products/p-1')

    fireEvent.click(link)
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/products/p-1'))
  })

  it('links the row even when the name could not be read', async () => {
    productRead.mockRejectedValue(normalizeError(404, {}))
    renderPage()
    await loaded()

    // The «—" the name gives up on is still a way into the perfume.
    fireEvent.click(
      within(tableRegion()).getByRole('link', { name: strings.admin.table.notSpecified }),
    )
    await waitFor(() => expect(screen.getByTestId('address')).toHaveTextContent('/products/p-1'))
  })

  /** The example of a UUID stands **inside** the box (owner request), so the toolbar is shorter. */
  it('holds the UUID example in the field, not under it', async () => {
    renderPage()
    await loaded()

    expect(field(strings.admin.stock.filter.productId).placeholder).toBe(
      strings.admin.stock.filter.productIdHint,
    )
  })

  /**
   * The measures of the columns are written down, not left to the content (owner request): a long
   * article or a long perfume name must cost a line inside its own column and never move the
   * columns next to it — nor move the whole table between two pages, which is the same complaint
   * wearing another dress. Under `table-fixed` the measures come from the `<colgroup>` alone, so
   * what a test can promise is that the group exists and covers every heading, one `<col>` per
   * `<th>`, which is the one way the two lists can drift apart.
   */
  it('gives every column its own measure instead of letting the content decide', async () => {
    renderPage()
    await loaded()

    const region = tableRegion()
    const cols = region.querySelectorAll('col')
    const headings = within(region).getAllByRole('columnheader')

    expect(headings).toHaveLength(7)
    expect(cols).toHaveLength(headings.length)

    /**
     * …and the measures add up to the minimum the table itself asks for. Nothing in CSS or in
     * React ties those two numbers together, so the day someone widens a column and forgets the
     * `min-w`, the columns are quietly squeezed back below what they were given — the exact bug
     * this table exists to prevent, arriving from the other side.
     */
    const px = (value: string) => Number(value.match(/\[(\d+)px\]/)?.[1] ?? 0)
    const sum = Array.from(cols).reduce((total, col) => total + px(col.className), 0)
    expect(px(screen.getByRole('table').className)).toBe(sum)
  })

  it('asks for the next page and leaves that in the URL', async () => {
    list.mockResolvedValue(firstPage([position()], { totalElements: 40, totalPages: 2 }))
    renderPage()
    await loaded()

    fireEvent.click(button(strings.admin.table.nextPage))

    await waitFor(() => expect(sentListQuery()).toEqual({ page: 1, size: 20 }))
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe(`${PANEL}?page=2`))
  })

  it('sends the productId filter as the single query the endpoint has', async () => {
    renderPage()
    await loaded()

    fireEvent.change(field(strings.admin.stock.filter.productId), { target: { value: ' p-9 ' } })
    fireEvent.click(button(strings.admin.stock.filter.apply))

    await waitFor(() => expect(sentListQuery()).toEqual({ page: 0, size: 20, productId: 'p-9' }))
  })

  it('re-reads the list on «Обновить»', async () => {
    renderPage()
    await loaded()

    fireEvent.click(button(strings.admin.refresh))

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('shows the refusal of the gateway as a sentence with a way to retry', async () => {
    list.mockRejectedValue(normalizeError(403, {}))
    renderPage()

    expect(await screen.findByText(strings.errors.status[403])).toBeTruthy()
    expect(screen.getByRole('button', { name: strings.common.retry })).toBeTruthy()
  })
})

describe('StockPage — replenish', () => {
  it('sends the receipt without a second question and takes the new numbers from the response', async () => {
    renderPage()
    await loaded()

    await openDialog('receive')
    fireEvent.change(field(strings.admin.stock.receive.field), { target: { value: '50' } })
    fireEvent.click(button(strings.admin.stock.receive.confirm))

    await waitFor(() =>
      expect(receipts).toHaveBeenCalledWith(
        `${SKU_PATH}/receipts`,
        expect.objectContaining({ method: 'POST', body: { quantity: 50 } }),
      ),
    )
    // The row is replaced from the response: `onHand` 40 → 90, without a second read of the list.
    expect(await screen.findByText(textIs('90'))).toBeTruthy()
    expect(list).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(strings.admin.stock.notice.saved)).toBeTruthy()
  })

  it('keeps an impossible number in the browser', async () => {
    renderPage()
    await loaded()

    await openDialog('receive')
    fireEvent.change(field(strings.admin.stock.receive.field), { target: { value: '0' } })
    fireEvent.click(button(strings.admin.stock.receive.confirm))

    expect(receipts).not.toHaveBeenCalled()
    expect(
      await screen.findByText(strings.admin.stock.range.below.replace('{min}', '1')),
    ).toBeTruthy()
  })
})

describe('StockPage — stocktaking', () => {
  it('asks once more before it lowers a quantity', async () => {
    renderPage()
    await loaded()

    await openDialog('setOnHand')
    fireEvent.change(field(strings.admin.stock.setOnHand.field), { target: { value: '10' } })

    expect(
      await screen.findByText(
        strings.admin.stock.setOnHand.reduceHint.replace('{from}', '40').replace('{to}', '10'),
      ),
    ).toBeTruthy()

    fireEvent.click(button(strings.admin.stock.setOnHand.confirm))
    expect(onHandWrite).not.toHaveBeenCalled()

    fireEvent.click(button(strings.admin.stock.setOnHand.reduceConfirm))
    await waitFor(() =>
      expect(onHandWrite).toHaveBeenCalledWith(
        `${SKU_PATH}/on-hand`,
        expect.objectContaining({ method: 'PUT', body: { onHand: 10 }, conflict: 'onHand' }),
      ),
    )
    expect(await screen.findByText(textIs('10'))).toBeTruthy()
  })

  it('does not ask when the number goes up', async () => {
    renderPage()
    await loaded()

    await openDialog('setOnHand')
    fireEvent.change(field(strings.admin.stock.setOnHand.field), { target: { value: '80' } })
    fireEvent.click(button(strings.admin.stock.setOnHand.confirm))

    await waitFor(() => expect(onHandWrite).toHaveBeenCalledTimes(1))
  })

  /**
   * «Остаток уменьшится…» is said in the note line of the field itself (owner request,
   * 2026-12-04): the same place and the same size as the limit sentence it stands in for, only in
   * red. Before a number is typed that line holds `setOnHand.limit`; after a lower one it holds the
   * reduction. One and the same element on both sides of the change — nothing arrives, nothing
   * moves, and the second click is still the thing that lets the write go out.
   */
  it('says the reduction in the note line of the field, in red', async () => {
    renderPage()
    await loaded()

    await openDialog('setOnHand')

    // The line `Input` ties to the field with `aria-describedby` — the note, whatever it says.
    function noteLine(): HTMLElement {
      const id = field(strings.admin.stock.setOnHand.field).getAttribute('aria-describedby')
      expect(typeof id).toBe('string')
      return document.getElementById(id as string) as HTMLElement
    }

    const before = noteLine()
    expect(before).toHaveTextContent(strings.admin.stock.setOnHand.limit)
    expect(before).toHaveClass('text-xs')
    expect(before).not.toHaveClass('text-danger')

    fireEvent.change(field(strings.admin.stock.setOnHand.field), { target: { value: '1' } })

    const after = noteLine()
    expect(after).toBe(before)
    expect(after).toHaveTextContent(
      strings.admin.stock.setOnHand.reduceHint.replace('{from}', '40').replace('{to}', '1'),
    )
    expect(after).toHaveClass('text-danger')
  })

  /**
   * The one `409` this operation has. The value that caused it stays on screen — the manager
   * raises the number rather than typing it again — and the dialog does not claim anything
   * happened: the row still shows the old quantity.
   */
  it('shows the reserve rule when the backend refuses', async () => {
    onHandWrite.mockRejectedValue(normalizeError(409, {}, { conflict: 'onHand' }))
    renderPage()
    await loaded()

    await openDialog('setOnHand')
    fireEvent.change(field(strings.admin.stock.setOnHand.field), { target: { value: '3' } })
    fireEvent.click(button(strings.admin.stock.setOnHand.confirm))
    fireEvent.click(button(strings.admin.stock.setOnHand.reduceConfirm))

    expect(await screen.findByText(strings.errors.conflict.onHand)).toBeTruthy()
    expect(field(strings.admin.stock.setOnHand.field)).toHaveValue('3')
    // Nothing was written: the table still shows the quantity it showed before the attempt.
    expect(within(tableRegion()).getByText(textIs('40'))).toBeTruthy()
  })

  /** A double click must not become two writes — there is no idempotency key for these. */
  it('stops the second click while the first is still on its way', async () => {
    let settle: (value: StockItemDto) => void = () => undefined
    onHandWrite.mockReturnValue(
      new Promise<StockItemDto>((resolve) => {
        settle = resolve
      }),
    )
    renderPage()
    await loaded()

    await openDialog('setOnHand')
    fireEvent.change(field(strings.admin.stock.setOnHand.field), { target: { value: '80' } })
    fireEvent.click(button(strings.admin.stock.setOnHand.confirm))

    await waitFor(() => expect(onHandWrite).toHaveBeenCalledTimes(1))
    expect(button(strings.admin.stock.setOnHand.confirm)).toBeDisabled()

    fireEvent.click(button(strings.admin.stock.setOnHand.confirm))
    expect(onHandWrite).toHaveBeenCalledTimes(1)

    settle(position({ onHand: 80, available: 75 }))
    expect(await screen.findByText(textIs('80'))).toBeTruthy()
  })

  /*
   * The table is not re-read immediately after a write: the row already carries what the backend
   * answered, and the second read that Kafka makes necessary is scheduled, not fired here. The
   * pause itself is proven in `useDelayedReread.test.tsx`, where a timer can be moved without
   * freezing the rest of the page with it.
   */
  it('does not chase the list with a second read right after a write', async () => {
    renderPage()
    await loaded()

    await openDialog('receive')
    fireEvent.change(field(strings.admin.stock.receive.field), { target: { value: '50' } })
    fireEvent.click(button(strings.admin.stock.receive.confirm))

    await waitFor(() => expect(receipts).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(screen.getByText(textIs('90'))).toBeTruthy())
    expect(list).toHaveBeenCalledTimes(1)
  })
})
