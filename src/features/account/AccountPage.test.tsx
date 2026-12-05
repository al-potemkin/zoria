import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountPage } from '@/features/account/AccountPage'
import { fetchProfile, updateAddress, updateProfile } from '@/features/account/api'
import type { AddressDto, ProfileDto } from '@/features/account/api'
import { fetchOrders } from '@/features/orders/api'
import type { OrderListDto, OrderSummaryDto } from '@/features/orders/api'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { AppError } from '@/lib/errors'
import { formatDate, formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

vi.mock('@/features/account/api', () => ({
  fetchProfile: vi.fn(),
  updateProfile: vi.fn(),
  updateAddress: vi.fn(),
}))

vi.mock('@/features/orders/api', () => ({
  fetchOrder: vi.fn(),
  fetchOrders: vi.fn(),
  cancelOrder: vi.fn(),
  requestReturn: vi.fn(),
  simulatePayment: vi.fn(),
}))

const api = {
  fetchProfile: vi.mocked(fetchProfile),
  updateProfile: vi.mocked(updateProfile),
  updateAddress: vi.mocked(updateAddress),
}
const ordersApi = { fetchOrders: vi.mocked(fetchOrders) }

const kyiv: AddressDto = { city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '01001' }

/** The wire shape of `GET /api/users/me`; every field is optional in the contract. */
const profile = (over: ProfileDto = {}): ProfileDto => ({
  firstName: 'Іван',
  lastName: 'Петренко',
  email: 'ivan@example.com',
  phone: '+380501234567',
  address: kyiv,
  ...over,
})

const listPage = (content: OrderSummaryDto[], over = {}): OrderListDto => ({
  content,
  page: 0,
  size: 20,
  totalElements: content.length,
  totalPages: 1,
  ...over,
})

/**
 * jsdom has no `IntersectionObserver`, and "the end of the list came into view" is precisely the thing
 * these tests are about (the buttons that used to answer it are gone — owner request, 2026-12-04). So
 * the observer is replaced by one that records what it was asked to watch and hands the moment over to
 * the test that asks for it.
 */
class FakeObserver {
  static built: FakeObserver[] = []
  targets: Element[] = []
  options: IntersectionObserverInit
  private readonly callback: IntersectionObserverCallback
  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback
    this.options = options
    FakeObserver.built.push(this)
  }
  observe(target: Element): void {
    this.targets.push(target)
  }
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
  /** The customer scrolled to the end. */
  reachEnd(): void {
    this.callback(
      this.targets.map((target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry),
      this as unknown as IntersectionObserver,
    )
  }
}

const observer = (): FakeObserver => {
  const last = FakeObserver.built.at(-1)
  if (!last) throw new Error('the history built no observer')
  return last
}

const summary: OrderSummaryDto = {
  id: 'order-1',
  userId: 'u-1',
  status: 'PAID',
  totalAmount: 6500,
  createdAt: '2025-12-05T18:00:00Z',
}

/** The spec types `status` as its enum; an unknown value has to be pushed past the compiler. */
const withStatus = (value: string): OrderSummaryDto => ({
  ...summary,
  status: value as OrderSummaryDto['status'],
})

function authStub(over: Partial<AuthValue> = {}): AuthValue {
  return {
    status: 'ready',
    configured: true,
    user: { id: 'u-1', roles: [] },
    roles: [],
    failed: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    ...over,
  }
}

function renderPage(auth: AuthValue = authStub()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: Infinity } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <MemoryRouter>
      <AuthContext.Provider value={auth}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  )

  return { ...render(<AccountPage />, { wrapper }), auth, client }
}

const section = (name: string): HTMLElement => screen.getByRole('region', { name })
const profileCard = (): HTMLElement => section(strings.account.profile)
const addressCard = (): HTMLElement => section(strings.account.address)
const historyCard = (): HTMLElement => section(strings.account.history)

/**
 * The cards are empty shells until the profile arrives, and «Изменить» is the first thing they
 * can only show once it has. Waiting for that is what "the cabinet is ready" means here —
 * waiting for a value would tie every test to one fixture.
 */
async function ready(): Promise<void> {
  await waitFor(() =>
    expect(within(profileCard()).getByRole('button', { name: strings.account.edit })).toBeEnabled(),
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.fetchProfile.mockResolvedValue(profile())
  api.updateProfile.mockResolvedValue(profile())
  api.updateAddress.mockResolvedValue(undefined)
  ordersApi.fetchOrders.mockResolvedValue(listPage([summary]))
  FakeObserver.built = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})

describe('AccountPage — profile', () => {
  it('shows the four fields the gateway sent', async () => {
    renderPage()
    await ready()

    expect(profileCard()).toHaveTextContent('Іван')
    expect(profileCard()).toHaveTextContent('Петренко')
    expect(profileCard()).toHaveTextContent('ivan@example.com')
    expect(profileCard()).toHaveTextContent('+380501234567')
  })

  /** The contract makes every field optional, so a blank profile is a normal first visit. */
  it('says «Не указано» in every empty field instead of hiding it', async () => {
    api.fetchProfile.mockResolvedValue({ address: undefined })

    renderPage()
    await ready()

    // Four fields on the screen, four times the same word — and no invented placeholder.
    expect(within(profileCard()).getAllByText(strings.common.notSpecified)).toHaveLength(4)
  })

  it('keeps the card loading until the profile arrives, and never shows a fake value', async () => {
    let release: ((value: ProfileDto) => void) | null = null
    api.fetchProfile.mockReturnValue(
      new Promise<ProfileDto>((resolve) => {
        release = resolve
      }),
    )

    renderPage()
    const card = profileCard()
    expect(within(card).getAllByTestId('skeleton').length).toBeGreaterThan(0)
    expect(within(card).queryByText('Іван')).toBeNull()

    await act(async () => {
      release?.(profile())
    })
    await waitFor(() => expect(card).toHaveTextContent('Іван'))
  })

  it('opens the form with the saved values in it', async () => {
    renderPage()
    await ready()

    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))

    expect(within(profileCard()).getByLabelText(strings.account.fields.phone)).toHaveValue(
      '+380501234567',
    )
    expect(within(profileCard()).getByLabelText(strings.account.fields.email)).toHaveValue(
      'ivan@example.com',
    )
  })

  /** AGENTS.md §7: PUT replaces the profile, so an omitted field risks being cleared. */
  it('saves the complete object, with the address carried through unchanged', async () => {
    api.updateProfile.mockResolvedValue(profile({ firstName: 'Оля' }))

    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.change(within(profileCard()).getByLabelText(strings.account.fields.firstName), {
      target: { value: 'Оля' },
    })
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() => expect(api.updateProfile).toHaveBeenCalledTimes(1))
    expect(api.updateProfile.mock.calls[0]?.[0]).toEqual({
      firstName: 'Оля',
      lastName: 'Петренко',
      email: 'ivan@example.com',
      phone: '+380501234567',
      address: kyiv,
    })

    // What the response said is what the card shows, without a second request.
    await waitFor(() => expect(profileCard()).toHaveTextContent('Оля'))
    expect(api.fetchProfile).toHaveBeenCalledTimes(1)
  })

  it('refuses an impossible phone and asks the gateway nothing', async () => {
    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))

    const phone = within(profileCard()).getByLabelText(strings.account.fields.phone)
    fireEvent.change(phone, { target: { value: '8501234567' } })
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() =>
      expect(within(profileCard()).getByText(strings.account.phoneError)).toBeInTheDocument(),
    )
    expect(phone).toHaveAccessibleDescription(strings.account.phoneError)
    expect(api.updateProfile).not.toHaveBeenCalled()
  })

  it('lets a field go empty, because every field is optional', async () => {
    api.updateProfile.mockResolvedValue(profile({ email: undefined }))

    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.change(within(profileCard()).getByLabelText(strings.account.fields.email), {
      target: { value: '' },
    })
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() => expect(api.updateProfile.mock.calls[0]?.[0]).toMatchObject({ email: '' }))
    await waitFor(() =>
      expect(within(profileCard()).getAllByText(strings.common.notSpecified).length).toBeGreaterThan(0),
    )
  })

  /** A `400 errors[]` names the field; the message goes under that field, not at the page end. */
  it('shows the gateway message under the field it names', async () => {
    api.updateProfile.mockRejectedValue(
      new AppError({
        status: 400,
        message: strings.errors.status[400],
        fieldErrors: { email: 'Email has wrong format' },
      }),
    )

    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.change(within(profileCard()).getByLabelText(strings.account.fields.email), {
      target: { value: 'not-an-email' },
    })
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() =>
      expect(within(profileCard()).getByText('Email has wrong format')).toBeInTheDocument(),
    )
    expect(within(profileCard()).getByLabelText(strings.account.fields.email)).toBeInvalid()
    // The edit stays open: a typed value must not be lost over a failed save.
    expect(within(profileCard()).getByLabelText(strings.account.fields.email)).toHaveValue(
      'not-an-email',
    )
  })

  it('leaves the form open and repeats the reason when the save fails', async () => {
    api.updateProfile.mockRejectedValue(
      new AppError({ status: 500, message: strings.errors.status[500] }),
    )

    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() =>
      expect(within(profileCard()).getByRole('alert')).toHaveTextContent(strings.errors.status[500]),
    )
    expect(within(profileCard()).getByLabelText(strings.account.fields.firstName)).toBeInTheDocument()
  })

  it('announces a finished save to a screen reader', async () => {
    api.updateProfile.mockResolvedValue(profile({ firstName: 'Оля' }))

    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.save }))

    // The line that carries it is a live region: nothing else on the page moves when a save
    // lands, so without it the customer has only a value that changed silently.
    await waitFor(() =>
      expect(within(profileCard()).getByText(strings.account.saved)).toBeInTheDocument(),
    )
    expect(within(profileCard()).getByRole('status')).toBeInTheDocument()
  })

  it('cancels the edit without a request and without changing what is shown', async () => {
    renderPage()
    await ready()
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.change(within(profileCard()).getByLabelText(strings.account.fields.firstName), {
      target: { value: 'Половина слова' },
    })
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.cancelEdit }))

    expect(api.updateProfile).not.toHaveBeenCalled()
    expect(profileCard()).toHaveTextContent('Іван')
    expect(profileCard()).not.toHaveTextContent('Половина слова')

    // And the draft is gone, not hidden: the next edit opens with the saved values again.
    fireEvent.click(within(profileCard()).getByRole('button', { name: strings.account.edit }))
    expect(within(profileCard()).getByLabelText(strings.account.fields.firstName)).toHaveValue('Іван')
  })
})

describe('AccountPage — address', () => {
  it('shows the saved address', async () => {
    renderPage()
    await ready()

    expect(addressCard()).toHaveTextContent('Київ')
    expect(addressCard()).toHaveTextContent('Хрещатик, 22')
    expect(addressCard()).toHaveTextContent('01001')
  })

  it('says what to do when no address is stored', async () => {
    api.fetchProfile.mockResolvedValue(profile({ address: undefined }))

    renderPage()
    await ready()

    expect(addressCard()).toHaveTextContent(strings.account.addressEmptyHint)
    expect(within(addressCard()).queryByText('01001')).toBeNull()
  })

  it('saves the three address lines', async () => {
    renderPage()
    await ready()
    fireEvent.click(within(addressCard()).getByRole('button', { name: strings.account.edit }))
    fireEvent.change(within(addressCard()).getByLabelText(strings.account.fields.city), {
      target: { value: 'Львів' },
    })
    fireEvent.click(within(addressCard()).getByRole('button', { name: strings.account.save }))

    await waitFor(() =>
      expect(api.updateAddress).toHaveBeenCalledWith({
        city: 'Львів',
        addressLine: 'Хрещатик, 22',
        postalCode: '01001',
      }),
    )
    // The card shows what the server keeps, so the profile is re-read after the write.
    await waitFor(() => expect(api.fetchProfile).toHaveBeenCalledTimes(2))
  })

  /**
   * There is no way to throw the address away (owner request, 2026-11-29): the card edits it.
   * `updateAddress({})` — the empty write the contract question Q21 was about — is therefore
   * not reachable from the customer UI, and no test pretends otherwise.
   */
  it('offers no way to clear the address', async () => {
    renderPage()
    await ready()

    expect(within(addressCard()).queryByRole('button', { name: /очистить/i })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.updateAddress).not.toHaveBeenCalled()
  })
})

describe('AccountPage — order history', () => {
  const row = (): HTMLElement =>
    within(historyCard()).getByRole('link', { name: new RegExp(strings.account.openOrder) })

  it('lists the orders with date, status and total, each linking to its page', async () => {
    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    expect(row()).toHaveAttribute('href', `/orders/${summary.id}`)
    expect(row()).toHaveTextContent(formatDate(summary.createdAt))
    expect(row()).toHaveTextContent(strings.order.status.PAID)
    // The money is compared through `textIs`: uk-UA groups thousands with a narrow no-break
    // space, which the DOM matcher and the raw string would otherwise disagree about.
    expect(within(row()).getByText(textIs(formatPrice(6500)))).toBeInTheDocument()
  })

  it('shows six rows and keeps the rest of the history behind the list’s own scrollbar (owner request, 2026-12-05)', async () => {
    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    const list = row().closest('ul')
    expect(list).not.toBeNull()
    // Six rows of the 85.44 px one measures in Chromium. jsdom scrolls nothing, so what is asserted
    // here is the geometry the browser was asked for and the one thing it must not be given.
    expect(list?.className).toContain('max-h-[32.1rem]')
    expect(list?.className).toContain('overflow-y-auto')

    // The cabinet broke over exactly this class on 2026-12-04: with the pointer on the list a 500 px
    // wheel left `scrollY` at 0, and the region refused to hand the gesture back, so «Управление»,
    // the footer and everything else under the list were out of reach. Six rows in a box is what the
    // owner asked for the day after; the rest of the page stays one flick away, because the box does
    // not contain the scroll.
    for (const trap of ['overscroll-contain', 'overscroll-y-contain', 'overscroll-behavior']) {
      expect(list?.className).not.toContain(trap)
    }

    // …and the box is positioned, which is the second half of the same defect (owner request,
    // 2026-12-05: «скролл заказов не должен ломать скролл страницы»). Every row's `sr-only` span is
    // `position: absolute`, and an unpositioned scroll box is not its containing block: the spans were
    // laid out against the initial one, so the region did not clip them and the document counted them
    // as its own — measured in Chromium at 1280×900, `body` 1266 px and a page that scrolled 1420 px
    // with 21 rows read, 3129 px with 41: up to 2763 px of empty space under the footer. Positioned,
    // the page stops at its own 493 px and the phantom is 0 at 21, 41 and 60 rows.
    expect(list?.className).toContain('relative')
  })

  it('shows placeholders while the list is loading', () => {
    ordersApi.fetchOrders.mockReturnValue(new Promise<never>(() => undefined))

    renderPage()
    expect(within(historyCard()).getAllByTestId('skeleton').length).toBeGreaterThan(0)
    expect(within(historyCard()).getByText(strings.account.historyLoading)).toBeInTheDocument()
  })

  it('says a first order will appear here, and offers no button for it', async () => {
    ordersApi.fetchOrders.mockResolvedValue(listPage([]))

    renderPage()
    await waitFor(() =>
      expect(within(historyCard()).getByText(strings.account.historyEmptyHint)).toBeInTheDocument(),
    )
    // The header is the way to the catalogue; the empty list does not repeat it (owner request).
    expect(within(historyCard()).queryByRole('link', { name: strings.cart.toCatalogue })).toBeNull()
  })

  it('reports a failure with a retry that asks again', async () => {
    ordersApi.fetchOrders.mockRejectedValueOnce(
      new AppError({ status: 500, message: strings.errors.status[500], traceId: 'tr-9' }),
    )

    renderPage()
    await waitFor(() => expect(within(historyCard()).getByRole('alert')).toBeInTheDocument())
    expect(historyCard()).toHaveTextContent(strings.errors.status[500])
    expect(historyCard()).toHaveTextContent('tr-9')

    fireEvent.click(within(historyCard()).getByRole('button', { name: strings.common.retry }))
    await waitFor(() => expect(ordersApi.fetchOrders).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(historyCard()).toHaveTextContent(strings.order.status.PAID))
  })

  /**
   * The rest of a long history arrives by itself now that the customer has reached the end of it
   * (owner request, 2026-12-04: «когда заказов много убери кнопки Далее/Назад и реализуй бесконечную
   * прокрутку»). Two things are asserted here and both of them are the request: the page asked for is
   * `1`, 0-based as the contract says, and the size is the one the requirements fix at 20.
   */
  it('asks the gateway for the next page when the list reaches its end', async () => {
    const second: OrderSummaryDto = { ...summary, id: 'order-2' }
    ordersApi.fetchOrders.mockImplementation(async (page: number) =>
      listPage(page === 0 ? [summary] : [second], { page, totalElements: 21, totalPages: 2 }),
    )

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())
    expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(0, 20, expect.anything())

    // The buttons are gone, and with them the page counter: what is on screen is «the orders read so
    // far», and a sentence about page 2 of 2 would promise a list nobody can jump through.
    expect(within(historyCard()).queryByRole('navigation')).toBeNull()

    await act(async () => observer().reachEnd())

    // The end that counts is the end of the box, not the end of the page: `root: null` would watch
    // the viewport, and since 2026-12-05 the six rows scroll inside the list.
    expect(observer().options.root).toBe(row().closest('ul'))

    await waitFor(() =>
      expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(1, 20, expect.anything()),
    )
    // The two pages are one list, not two: the second page is added under the first.
    await waitFor(() =>
      expect(within(historyCard()).getAllByRole('link')).toHaveLength(2),
    )
  })

  /** One page is the whole history, so there is nothing to fetch and no line saying there is. */
  it('does not watch for the end of a list that has no second page', async () => {
    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    expect(ordersApi.fetchOrders).toHaveBeenCalledTimes(1)
    expect(FakeObserver.built).toHaveLength(0)
    expect(within(historyCard()).queryByText(strings.account.historyMore)).toBeNull()
  })

  /** The list hides what it cannot open rather than rendering a dead link. */
  it('skips a row without an id', async () => {
    ordersApi.fetchOrders.mockResolvedValue(listPage([{ status: 'PAID', totalAmount: 100 }, summary]))

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    expect(within(historyCard()).getAllByRole('link')).toHaveLength(1)
    expect(row()).toHaveAttribute('href', `/orders/${summary.id}`)
  })

  it('renders an unknown status as it came, in the middle of the list', async () => {
    ordersApi.fetchOrders.mockResolvedValue(listPage([withStatus('IN_PRODUCTION')]))

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    expect(row()).toHaveTextContent(strings.order.unknownStatus.replace('{status}', 'IN_PRODUCTION'))
  })
})

describe('AccountPage — profile read failure and sign out', () => {
  it('says the profile could not be read, and still lists the orders', async () => {
    api.fetchProfile.mockRejectedValue(new AppError({ status: 403, message: strings.errors.status[403] }))

    renderPage()

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument())
    expect(screen.getByText(strings.errors.status[403])).toBeInTheDocument()
    // A different service, a different failure: the history is not held hostage by the profile.
    await waitFor(() =>
      expect(historyCard()).toHaveTextContent(strings.order.status.PAID),
    )
  })

  /** Owner request: the page has no sign-out control of its own. The header carries the only
      one, right next to the link that brought the customer here. */
  it('offers no second way out on the page', async () => {
    renderPage()
    await ready()

    expect(screen.queryByRole('button', { name: strings.auth.signOut })).toBeNull()
  })

  /**
   * All three panels of F10 are built now (products, warehouse, orders), so the cabinet offers a
   * manager exactly the ones their token names. A manager is still a customer first: the profile and
   * their own orders stay on the same page either way (AGENTS.md §7).
   */
  it('opens the panels a manager’s roles name, and no other', async () => {
    renderPage(authStub({ roles: ['ORDER_MANAGER', 'PRODUCT_MANAGER'] }))
    await ready()

    expect(screen.getByText(strings.admin.sectionTitle)).toBeTruthy()
    expect(screen.getByRole('link', { name: strings.admin.tabs.ORDER_MANAGER })).toBeTruthy()
    expect(screen.getByRole('link', { name: strings.admin.tabs.PRODUCT_MANAGER })).toBeTruthy()
    // No warehouse card for a token that does not carry `INVENTORY_MANAGER`.
    expect(screen.queryByRole('link', { name: strings.admin.tabs.INVENTORY_MANAGER })).toBeNull()
  })

  /** A single-role manager gets one card, and the customer cabinet underneath it as before. */
  it('is still the customer cabinet for a product manager', async () => {
    renderPage(authStub({ roles: ['PRODUCT_MANAGER'] }))
    await ready()

    expect(screen.getByRole('link', { name: strings.admin.tabs.PRODUCT_MANAGER })).toBeTruthy()
    expect(screen.getByText(strings.account.title)).toBeTruthy()
  })
})
