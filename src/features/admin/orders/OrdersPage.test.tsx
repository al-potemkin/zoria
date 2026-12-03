import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OrdersPage } from '@/features/admin/orders/OrdersPage'
import type { OrderDto, OrderPageDto, OrderSummaryDto } from '@/features/admin/orders/api'
import { apiRequest } from '@/lib/api'
import type { ApiRequestOptions } from '@/lib/api'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { normalizeError } from '@/lib/errors'
import { formatDateTime, formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { orderStatusLabel, orderStatusValues } from '@/features/orders/order-status'
import { textIs } from '@/test/queries'

/**
 * The orders panel against a mocked **gateway**, not a mocked feature module: every assertion below
 * reads a path, a method and a body (`/api/order/manage/{id}/return/confirm`, `POST`, no body), so
 * a test here fails if the wire shape drifts — the one thing a panel like this can really get wrong.
 * The default mock rejects anything unexpected, so an invented endpoint cannot pass unnoticed.
 */
vi.mock('@/lib/api', () => ({ apiRequest: vi.fn() }))

const api = vi.mocked(apiRequest)

/** One spy per operation, so a test can say which call it is configuring. */
const list = vi.fn()
const read = vi.fn()
const ship = vi.fn()
const confirmReturn = vi.fn()
const rejectReturn = vi.fn()

const copy = strings.admin.orders
const ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const SHORT = '3fa85f64'
const MANAGE = '/api/order/manage'
const ORDER = `${MANAGE}/${ID}`
const PANEL = '/account/manage/orders'

const summary = (over: OrderSummaryDto = {}): OrderSummaryDto => ({
  id: ID,
  userId: 'u-1',
  status: 'PAID',
  totalAmount: 3200,
  expiresAt: '2026-12-02T12:00:00Z',
  createdAt: '2026-12-02T10:00:00Z',
  ...over,
})

const firstPage = (content: OrderSummaryDto[], over: Partial<OrderPageDto> = {}): OrderPageDto => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: 1,
  ...over,
})

/** The full order: the summary plus the snapshot of the delivery and the lines. */
const full = (over: OrderDto = {}): OrderDto => ({
  ...summary(),
  delivery: {
    recipientName: 'Ирина Коваль',
    recipientPhone: '+380501234567',
    city: 'Львів',
    address: 'вул. Січових Стрільців, 8',
  },
  items: [
    {
      sku: 'ZOR-IRIS-50',
      productId: 'p-1',
      productName: 'Ночной ирис',
      volumeMl: 50,
      unitPrice: 3200,
      quantity: 2,
      lineTotal: 6400,
    },
  ],
  ...over,
})

/** A promise the test decides to settle, so a request can be held in flight. */
function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => undefined
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const auth: AuthValue = {
  status: 'ready',
  configured: true,
  user: { id: 'm-1', roles: ['ORDER_MANAGER'] },
  roles: ['ORDER_MANAGER'],
  failed: false,
  signIn: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}

/** The address bar as text: «?status=PAID» in the URL is an acceptance criterion, not a detail. */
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

  return { client, ...render(<OrdersPage />, { wrapper }) }
}

/** The first page is on screen — every test that is not about loading starts from here. */
async function loaded(): Promise<void> {
  await screen.findByText(SHORT)
}

const button = (name: string): HTMLElement => screen.getByRole('button', { name })
const tableRegion = (): HTMLElement => screen.getByRole('region', { name: copy.title })

/** The query the last list request carried, exactly as it goes over the wire (0-based page). */
function sentListQuery(): Record<string, unknown> {
  const call = api.mock.calls.filter(([path]) => path === MANAGE).at(-1)
  return (call?.[1] as ApiRequestOptions | undefined)?.query as Record<string, unknown>
}

/** Open the card of the one order on screen, or open it with a decision already chosen. */
async function openCard(action?: string): Promise<HTMLElement> {
  fireEvent.click(button(action ?? copy.actions.details))
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => expect(within(dialog).queryByText(copy.details.loading)).toBeNull())
  return dialog
}

beforeEach(() => {
  vi.clearAllMocks()

  list.mockResolvedValue(firstPage([summary()]))
  read.mockResolvedValue(full())
  ship.mockResolvedValue(full({ status: 'SHIPPED' }))
  confirmReturn.mockResolvedValue(full({ status: 'RETURNED' }))
  rejectReturn.mockResolvedValue(full({ status: 'RETURN_REJECTED' }))

  api.mockImplementation((path: string, options?: ApiRequestOptions) => {
    if (path === MANAGE) return list(options)
    if (path === ORDER) return read(path, options)
    if (path === `${ORDER}/ship`) return ship(path, options)
    if (path === `${ORDER}/return/confirm`) return confirmReturn(path, options)
    if (path === `${ORDER}/return/reject`) return rejectReturn(path, options)

    return Promise.reject(new Error(`the panel called an endpoint nobody documented: ${path}`))
  })
})

describe('OrdersPage — the list', () => {
  it('asks for the first page without a status and prints what the gateway sent', async () => {
    renderPage()
    await loaded()

    expect(sentListQuery()).toEqual({ page: 0, size: 20 })
    expect(screen.getByText(SHORT)).toBeTruthy()
    expect(within(tableRegion()).getByText(formatDateTime('2026-12-02T10:00:00Z'))).toBeTruthy()
    expect(within(tableRegion()).getByText(strings.order.status.PAID)).toBeTruthy()
    expect(within(tableRegion()).getByText(textIs(formatPrice(3200)))).toBeTruthy()
  })

  /**
   * The deadline is printed "only for «Ожидает оплаты»" (requirements). An `expiresAt` on a paid
   * order would read as something left to do about it.
   */
  it('prints the payment deadline only where a deadline still means something', async () => {
    list.mockResolvedValue(
      firstPage([
        summary({ status: 'AWAITING_PAYMENT' }),
        summary({ id: 'other-order', status: 'PAID' }),
      ]),
    )
    renderPage()
    await loaded()

    const deadline = within(tableRegion()).getByText(formatDateTime('2026-12-02T12:00:00Z'))
    expect(deadline).toBeTruthy()
    // The row above shows a moment to act; the paid one shows the mark for "nothing to say".
    expect(within(tableRegion()).getAllByText(strings.admin.table.notSpecified)).toHaveLength(1)
  })

  it('offers «Все» and every one of the eight statuses in the filter', async () => {
    renderPage()
    await loaded()

    const select = screen.getByLabelText(copy.filter.status) as HTMLSelectElement

    expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
      copy.filter.all,
      ...orderStatusValues.map(orderStatusLabel),
    ])
  })

  it('keeps the chosen status in the URL and asks the gateway for it', async () => {
    renderPage()
    await loaded()

    fireEvent.change(screen.getByLabelText(copy.filter.status), { target: { value: 'PAID' } })

    await waitFor(() => expect(sentListQuery()).toEqual({ page: 0, size: 20, status: 'PAID' }))
    await waitFor(() =>
      expect(screen.getByTestId('address').textContent).toBe(`${PANEL}?status=PAID`),
    )
  })

  /**
   * The queue button and the dropdown are two controls over one state, which is what this asserts:
   * the button is a shortcut to `status=RETURN_REQUESTED`, so it must agree with the dropdown in both
   * directions and pressing it again must be the way out.
   */
  it('treats the returns queue as the same filter the dropdown holds', async () => {
    renderPage()
    await loaded()
    const queue = button(copy.filter.returnsQueue)

    fireEvent.click(queue)
    await waitFor(() =>
      expect(screen.getByTestId('address').textContent).toBe(`${PANEL}?status=RETURN_REQUESTED`),
    )
    expect(queue.getAttribute('aria-pressed')).toBe('true')
    expect((screen.getByLabelText(copy.filter.status) as HTMLSelectElement).value).toBe(
      'RETURN_REQUESTED',
    )

    fireEvent.click(queue)
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe(PANEL))
    expect(button(copy.filter.returnsQueue).getAttribute('aria-pressed')).toBe('false')
  })

  /**
   * The table of the requirements: ship is offered for `PAID`, the two return decisions for
   * `RETURN_REQUESTED`, and nothing at all for the six other statuses. Not one extra button is
   * rendered "for completeness" — the backend owns the state machine and this panel does not
   * contradict it.
   */
  it('shows the actions of a status and nothing else', async () => {
    list.mockResolvedValue(firstPage(orderStatusValues.map((status) => summary({ id: `o-${status}`, status }))))
    renderPage()
    // The table itself, not a status word: every status label is also an option of the filter, so a
    // word alone does not prove the rows have arrived.
    await screen.findByRole('region', { name: copy.title })

    expect(screen.getAllByRole('button', { name: copy.actions.details })).toHaveLength(8)
    expect(screen.getAllByRole('button', { name: copy.actions.ship })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: copy.actions.confirmReturn })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: copy.actions.rejectReturn })).toHaveLength(1)
  })

  it('shows a status it has never met, in its own words, with nothing to do to it', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'IN_TRANSIT' as OrderSummaryDto['status'] })]))
    renderPage()
    await loaded()

    expect(within(tableRegion()).getByText('Статус: IN_TRANSIT')).toBeTruthy()
    expect(screen.queryByRole('button', { name: copy.actions.ship })).toBeNull()
  })

  it('asks for the next page and leaves that in the URL', async () => {
    list.mockResolvedValue(firstPage([summary()], { totalElements: 40, totalPages: 2 }))
    renderPage()
    await loaded()

    fireEvent.click(button(strings.admin.table.nextPage))

    await waitFor(() => expect(sentListQuery()).toEqual({ page: 1, size: 20 }))
    await waitFor(() => expect(screen.getByTestId('address').textContent).toBe(`${PANEL}?page=2`))
  })

  it('reads a pasted link: the queue on the second page, with 50 rows', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    renderPage(`${PANEL}?status=RETURN_REQUESTED&page=2&size=50`)
    await loaded()

    expect(sentListQuery()).toEqual({ page: 1, size: 50, status: 'RETURN_REQUESTED' })
  })

  it('re-reads the list on «Обновить»', async () => {
    renderPage()
    await loaded()

    fireEvent.click(button(strings.admin.refresh))

    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
  })

  it('says there is nothing when the answer is empty', async () => {
    list.mockResolvedValue(firstPage([]))
    renderPage()

    expect(await screen.findByText(strings.admin.table.empty)).toBeTruthy()
  })

  it('shows the refusal of the gateway as a sentence with a way to retry', async () => {
    list.mockRejectedValue(normalizeError(403, {}))
    renderPage()

    expect(await screen.findByText(strings.errors.status[403])).toBeTruthy()
    expect(screen.getByRole('button', { name: strings.common.retry })).toBeTruthy()
  })

  /**
   * The columns of this table are fixed (owner rule from the warehouse panel): a long status label or
   * a «Статус: UNKNOWN» sentence must not move the money out of its column. Six `<col>`s for six
   * `<th>`s, and the measures must add up to the table's own minimum — nothing in CSS or React ties
   * those numbers together, so this test is the only thing that does.
   */
  it('gives every column a measure, and the measures add up to the table', async () => {
    renderPage()
    await loaded()
    const table = screen.getByRole('table')
    const cols = table.querySelectorAll('col')

    expect(cols).toHaveLength(table.querySelectorAll('thead th').length)

    const px = (value: string) => Number(value.match(/\[(\d+)px\]/)?.[1] ?? 0)
    const sum = Array.from(cols).reduce((total, col) => total + px(col.className), 0)
    expect(px(table.className)).toBe(sum)
  })
})

describe('OrdersPage — the order card', () => {
  /**
   * The card never renders the row: it reads `GET /api/order/manage/{id}` — the management endpoint,
   * not the customer one — by the **full** id, because the list only prints eight characters.
   */
  it('reads the order by its full id and shows the snapshot it carries', async () => {
    renderPage()
    await loaded()
    const dialog = await openCard()

    expect(read).toHaveBeenCalledWith(ORDER, expect.objectContaining({}))
    // The id is printed inside the title of the card, in full, so it can be copied to a support call.
    expect(within(dialog).getByText(copy.details.title.replace('{id}', ID))).toBeTruthy()
    expect(within(dialog).getByText(strings.order.status.PAID)).toBeTruthy()
    expect(within(dialog).getByText('Ирина Коваль')).toBeTruthy()
    expect(within(dialog).getByText('+380501234567')).toBeTruthy()
    expect(within(dialog).getByText('Львів')).toBeTruthy()
    expect(within(dialog).getByText('вул. Січових Стрільців, 8')).toBeTruthy()
    expect(within(dialog).getByText('Ночной ирис')).toBeTruthy()
    expect(within(dialog).getByText('ZOR-IRIS-50')).toBeTruthy()
    expect(within(dialog).getByText('u-1')).toBeTruthy()
    expect(within(dialog).getByText(textIs('2'))).toBeTruthy()
    expect(within(dialog).getByText(textIs(formatPrice(6400)))).toBeTruthy()
  })

  /** Requirements: the buttons are available from the list **and** the order details. */
  it('offers the actions of this order inside the card too', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    read.mockResolvedValue(full({ status: 'RETURN_REQUESTED' }))
    renderPage()
    await loaded()
    const dialog = await openCard()

    expect(within(dialog).getByRole('button', { name: copy.actions.confirmReturn })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: copy.actions.rejectReturn })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.actions.ship })).toBeNull()
  })
})

describe('OrdersPage — a decision', () => {
  /**
   * Two things the requirements ask for in one interaction: a confirmation before the request goes
   * out, and — when the decision was started from the list — the contents of the order seen first,
   * so a manager returns a parcel knowing what is in it.
   */
  it('shows the order and asks a question before it ships anything', async () => {
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.ship)

    expect(within(dialog).getByText(copy.questions.ship)).toBeTruthy()
    expect(within(dialog).getByText('Ирина Коваль')).toBeTruthy()
    expect(ship).not.toHaveBeenCalled()
  })

  it('sends no body and no amount, and takes the new status from the response', async () => {
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.ship)

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.confirm }))

    await waitFor(() => expect(ship).toHaveBeenCalledTimes(1))
    expect(ship).toHaveBeenCalledWith(`${ORDER}/ship`, expect.objectContaining({ method: 'POST', conflict: 'ship' }))
    expect(vi.mocked(ship).mock.calls.at(-1)?.[1]).not.toHaveProperty('body')
    // The row the manager clicked now says what the response said, without a second read of the list.
    expect(await within(tableRegion()).findByText(strings.order.status.SHIPPED)).toBeTruthy()
    expect(list).toHaveBeenCalledTimes(1)
    expect(within(dialog).getByText(copy.notice.ship)).toBeTruthy()
  })

  /** The general acceptance criterion: a double click does not send two requests. */
  it('does not decide twice when the manager clicks twice', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    read.mockResolvedValue(full({ status: 'RETURN_REQUESTED' }))
    // An answer that stays out: «the request is in flight» is a moment this test has to be able to
    // hold still, and a mock that settles in a microtask would let the second click through as a
    // second, perfectly legal decision after the first one had already been answered.
    const gate = deferred<OrderDto>()
    rejectReturn.mockReturnValue(gate.promise)
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.rejectReturn)
    const confirm = within(dialog).getByRole('button', { name: copy.actions.confirm })

    // TanStack Query schedules the dispatch, so the request goes out on the next tick — the wait is
    // that tick, not a pause.
    fireEvent.click(confirm)
    await waitFor(() => expect(rejectReturn).toHaveBeenCalledTimes(1))
    // While the answer is out the button stops: a second click cannot become a second decision, and
    // the manager sees why nothing answers.
    expect(confirm.hasAttribute('disabled')).toBe(true)
    fireEvent.click(confirm)
    expect(rejectReturn).toHaveBeenCalledTimes(1)

    gate.resolve(full({ status: 'RETURN_REJECTED' }))
    await waitFor(() =>
      expect(within(dialog).getByText(strings.order.status.RETURN_REJECTED)).toBeTruthy(),
    )
  })

  /**
   * The `409` of this operation, in the words the requirements name for it, and the panel behind the
   * dialog is re-read — a conflict means somebody else moved this order, so the rows on screen are
   * not worth keeping.
   */
  it('explains a 409 in the words of the attempt and re-reads the panel', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    read.mockResolvedValue(full({ status: 'RETURN_REQUESTED' }))
    confirmReturn.mockRejectedValue(normalizeError(409, {}, { conflict: 'returnConfirm' }))
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.confirmReturn)

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.confirm }))

    expect(await within(dialog).findByText(strings.errors.conflict.returnConfirm)).toBeTruthy()
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    expect(within(dialog).queryByText(copy.notice.returnConfirmed)).toBeNull()
  })

  /**
   * `return/reject` is documented as answering with the order, but the requirements also prepare for
   * an empty answer: "if there is no body, the order must be re-fetched". So the panel does not
   * invent a status — it asks again, and says what the endpoint confirmed.
   */
  it('re-reads the order when the answer has no body instead of guessing a status', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    rejectReturn.mockResolvedValue(undefined)
    read.mockResolvedValue(full({ status: 'RETURN_REQUESTED' }))
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.rejectReturn)

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.confirm }))

    expect(await within(dialog).findByText(copy.notice.returnRejected)).toBeTruthy()
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2))
    // Nothing was claimed about the status, so the card still shows what the second read reported.
    expect(within(dialog).getByText(strings.order.status.RETURN_REQUESTED)).toBeTruthy()
  })

  /**
   * The queue is worked by more than one pair of hands. A row can say `RETURN_REQUESTED` while the
   * order behind it has long been returned: the question is never asked about a status the freshly
   * read order does not report, and nothing is sent.
   */
  it('refuses to decide an order that changed while the card was opening', async () => {
    list.mockResolvedValue(firstPage([summary({ status: 'RETURN_REQUESTED' })]))
    read.mockResolvedValue(full({ status: 'RETURNED' }))
    renderPage()
    await loaded()
    const dialog = await openCard(copy.actions.confirmReturn)

    expect(await within(dialog).findByText(copy.stale)).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.actions.confirm })).toBeNull()
    expect(confirmReturn).not.toHaveBeenCalled()
  })

  /**
   * The sentence «Возврат подтверждён» arrives inside a panel that is centred on the screen, and an
   * arriving sentence moves the panel and its buttons (owner rule, learned twice in F10b). The line
   * is therefore one and the same element before and after the decision — a test of identity, not of
   * text, because a new element in the same place is exactly what would move the buttons.
   */
  it('says what changed on the line that was already there', async () => {
    renderPage()
    await loaded()
    // Opened to read, not to decide: the line starts empty, and every sentence that follows arrives in
    // the same element — the question, then the answer.
    const dialog = await openCard()
    const line = within(dialog).getByRole('status')
    expect(line.textContent).toBe('')

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.ship }))
    await waitFor(() => expect(line.textContent).toBe(copy.questions.ship))

    fireEvent.click(within(dialog).getByRole('button', { name: copy.actions.confirm }))

    await within(dialog).findByText(copy.notice.ship)
    expect(within(dialog).getByRole('status')).toBe(line)
  })
})
