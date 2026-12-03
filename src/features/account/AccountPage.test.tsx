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

  it('scrolls the list after five rows instead of growing the cabinet (owner request)', async () => {
    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    const list = row().closest('ul')
    expect(list).not.toBeNull()
    expect(list?.className).toContain('overflow-y-auto')
    // Five rows of this markup, each measured at 85 px in Chromium.
    expect(list?.className).toContain('max-h-[425px]')
    // The same skin the filter block of the catalogue wears.
    expect(list?.className).toContain('scrollbar-width:thin')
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

  it('asks the gateway for the next page, 0-based as the contract says', async () => {
    ordersApi.fetchOrders.mockResolvedValue(listPage([summary], { totalElements: 21, totalPages: 2 }))

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())
    const nav = () =>
      within(historyCard()).getByRole('navigation', { name: strings.account.pagination })

    expect(within(nav()).getByRole('button', { name: strings.account.prevPage })).toBeDisabled()
    fireEvent.click(within(nav()).getByRole('button', { name: strings.account.nextPage }))

    await waitFor(() =>
      expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(1, 20, expect.anything()),
    )
    // Asked again, the list has no data for the new page yet, so the whole block (the nav with
    // it) is replaced — every look below therefore goes through the DOM of the moment.
    await waitFor(() => expect(nav()).toHaveTextContent('Страница 2 из 2'))
    expect(within(nav()).getByRole('button', { name: strings.account.nextPage })).toBeDisabled()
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
