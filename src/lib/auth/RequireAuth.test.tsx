import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { RequireAuth } from '@/lib/auth/RequireAuth'
import { strings } from '@/lib/strings'

/**
 * What the guard owes the customer: wait for the silent check, ask Keycloak once per visit,
 * show the page to a signed-in customer and never show it to anybody else. Starting the
 * sign-in itself is `AuthProvider`'s business (and Keycloak's pages).
 */
function authStub(over: Partial<AuthValue> = {}): AuthValue {
  return {
    status: 'ready',
    configured: true,
    user: null,
    roles: [],
    failed: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    ...over,
  }
}

const tree = (auth: AuthValue, path = '/checkout') => (
  <MemoryRouter initialEntries={[path]}>
    <AuthContext.Provider value={auth}>
      <RequireAuth>
        <h1>Оформление заказа</h1>
      </RequireAuth>
    </AuthContext.Provider>
  </MemoryRouter>
)

const guardedPage = () => screen.queryByRole('heading', { name: 'Оформление заказа' })

describe('RequireAuth', () => {
  it('shows the page to a signed-in customer', () => {
    render(tree(authStub({ user: { id: 'sub-1', roles: [] } })))

    expect(guardedPage()).not.toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('waits for the silent check instead of bouncing a customer who is already signed in', () => {
    const auth = authStub({ status: 'checking' })
    render(tree(auth))

    expect(screen.getByRole('status')).toHaveTextContent(strings.auth.checking)
    expect(guardedPage()).toBeNull()
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  it('sends an anonymous visitor to sign-in and keeps the page from them', () => {
    const auth = authStub()
    render(tree(auth))

    expect(auth.signIn).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent(strings.auth.redirecting)
    expect(guardedPage()).toBeNull()
  })

  it('asks for sign-in once per visit, even when the session object changes under it', () => {
    const first = authStub()
    const { rerender } = render(tree(first))
    expect(first.signIn).toHaveBeenCalledTimes(1)

    // A fresh provider value (navigation, a notice dismissed) must not start a second hop.
    const second = authStub()
    rerender(tree(second))

    expect(second.signIn).not.toHaveBeenCalled()
    expect(first.signIn).toHaveBeenCalledTimes(1)
  })

  it('says there is nothing to sign in to when no client is configured', () => {
    const auth = authStub({ configured: false })
    render(tree(auth, '/account'))

    expect(screen.getByRole('heading', { name: strings.auth.unavailableTitle })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(strings.auth.unavailable)
    expect(screen.queryByRole('button', { name: strings.auth.retry })).toBeNull()
    expect(auth.signIn).not.toHaveBeenCalled()
    expect(guardedPage()).toBeNull()
  })

  it('offers a retry when Keycloak did not answer, and signs in on it', () => {
    const auth = authStub({ failed: true })
    render(tree(auth, '/orders/o-1'))

    expect(screen.getByRole('alert')).toHaveTextContent(strings.auth.unavailableHint)

    fireEvent.click(screen.getByRole('button', { name: strings.auth.retry }))

    expect(auth.signIn).toHaveBeenCalledTimes(2)
  })
})
