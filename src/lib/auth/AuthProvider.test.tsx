import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '@/lib/auth/AuthProvider'
import { useAuth } from '@/lib/auth/context'
import type { AuthSession } from '@/lib/auth/keycloak'
import type { AuthUser } from '@/lib/auth/session'
import { queryClient } from '@/lib/query'
import { strings } from '@/lib/strings'

/**
 * The provider is the only place that talks to `keycloak.ts`, so the flow is tested against
 * a fake session object — a real Keycloak is never contacted (and the browser client is not
 * registered for the test port anyway).
 */
function sessionStub(over: Partial<AuthSession> = {}): AuthSession {
  return {
    start: vi.fn(async () => undefined),
    user: vi.fn(() => null),
    signIn: vi.fn(async () => undefined),
    signUp: vi.fn(async () => undefined),
    signOut: vi.fn(async () => undefined),
    onUserChange: vi.fn(() => () => undefined),
    ...over,
  }
}

function Probe() {
  const auth = useAuth()
  return (
    <div>
      <span data-testid="status">{auth.status}</span>
      <span data-testid="user">{auth.user?.id ?? 'none'}</span>
      <span data-testid="roles">{auth.roles.join(',') || 'no-roles'}</span>
      <button onClick={() => auth.signIn()}>sign-in</button>
      <button onClick={() => auth.signIn('/cart')}>sign-in-to-cart</button>
      <button onClick={() => auth.signUp()}>sign-up</button>
      <button onClick={() => auth.signOut()}>sign-out</button>
      <Link to="/catalogue">to-catalogue</Link>
      <p>shop</p>
    </div>
  )
}

function pageAt(path = '/account?tab=orders', session?: AuthSession | null) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider session={session}>
        <Probe />
      </AuthProvider>
    </MemoryRouter>,
  )
}

const absolute = (path: string) => `${window.location.origin}${path}`
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

/** Captured from the fake session so a test can play "Keycloak changed its mind". */
let notify: () => void = () => undefined

beforeEach(() => {
  notify = () => undefined
  vi.restoreAllMocks()
})

describe('AuthProvider', () => {
  it('keeps the shop open while the silent check runs', () => {
    const session = sessionStub({ start: vi.fn(() => new Promise<void>(() => undefined)) })

    pageAt('/catalogue', session)

    expect(screen.getByText('shop')).toBeInTheDocument()
    expect(screen.getByTestId('status')).toHaveTextContent('checking')
    expect(session.start).toHaveBeenCalledTimes(1)
  })

  it('exposes the customer and the realm roles once the check answers', async () => {
    const user: AuthUser = { id: 'sub-9', roles: ['INVENTORY_MANAGER'] }
    const session = sessionStub({ user: vi.fn(() => user) })

    pageAt('/account', session)

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('user')).toHaveTextContent('sub-9')
    expect(screen.getByTestId('roles')).toHaveTextContent('INVENTORY_MANAGER')
  })

  it('signs in to the page the customer is on, and to an explicit one when asked', () => {
    const session = sessionStub()
    pageAt('/account?tab=orders', session)

    click('sign-in')
    click('sign-up')
    click('sign-in-to-cart')

    expect(session.signIn).toHaveBeenNthCalledWith(1, absolute('/account?tab=orders'))
    expect(session.signUp).toHaveBeenCalledWith(absolute('/account?tab=orders'))
    expect(session.signIn).toHaveBeenNthCalledWith(2, absolute('/cart'))
  })

  it('returns the customer to a deep link, not to the home page', () => {
    const session = sessionStub()
    pageAt('/orders/o-1', session)

    click('sign-in')

    expect(session.signIn).toHaveBeenCalledWith(absolute('/orders/o-1'))
  })

  it('reports a sign-in that cannot start, and stops reporting it after a move', async () => {
    const session = sessionStub({
      signIn: vi.fn(async () => {
        throw new Error('Keycloak unreachable')
      }),
    })
    pageAt('/checkout', session)

    click('sign-in')

    expect(await screen.findByRole('status')).toHaveTextContent(strings.auth.unavailable)

    fireEvent.click(screen.getByRole('link', { name: 'to-catalogue' }))

    await waitFor(() => expect(screen.queryByRole('status')).toBeNull())
  })

  it('says sign-in is unavailable instead of redirecting nowhere when no client is configured', async () => {
    pageAt('/account', null)

    click('sign-in')

    expect(await screen.findByRole('status')).toHaveTextContent(strings.auth.unavailable)
  })

  it('forgets the previous customer’s cached data when another one appears', async () => {
    const clear = vi.spyOn(queryClient, 'clear').mockImplementation(() => undefined)
    let current: AuthUser | null = null
    const session = sessionStub({
      user: vi.fn(() => current),
      onUserChange: vi.fn((listener: () => void) => {
        notify = listener
        return () => undefined
      }),
    })

    pageAt('/account', session)
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    clear.mockClear()

    current = { id: 'sub-2', roles: [] }
    notify()

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('sub-2'))
    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('clears the cabinet view on sign-out even when Keycloak cannot be reached', async () => {
    const current: AuthUser | null = { id: 'sub-3', roles: [] }
    const session = sessionStub({
      user: vi.fn(() => current),
      signOut: vi.fn(async () => {
        throw new Error('Keycloak unreachable')
      }),
    })

    pageAt('/account', session)
    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('sub-3'))

    click('sign-out')

    await waitFor(() => expect(screen.getByTestId('user')).toHaveTextContent('none'))
  })
})
