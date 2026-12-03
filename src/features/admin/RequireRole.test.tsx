import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { RequireRole } from '@/features/admin/RequireRole'
import type { ManagerRole } from '@/lib/auth/roles'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * A direct visit to a panel the token does not open: «Нет доступа», and the address stays where
 * it was — the requirements ask for a screen, not a redirect, so a manager who typed the wrong
 * panel can still read why. This guard is about what is rendered; the gateway is what refuses the
 * requests, and the panel shows that answer with the same words.
 */
const PANEL = '/account/manage/stock'
const ORDERS = '/account/manage/orders'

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

function Address() {
  const { pathname } = useLocation()
  return <p data-testid="address">{pathname}</p>
}

function renderPanel(auth: AuthValue, panel: string = PANEL, role: ManagerRole = 'INVENTORY_MANAGER') {
  return render(
    <MemoryRouter initialEntries={[panel]}>
      <Address />
      <AuthContext.Provider value={auth}>
        <Routes>
          <Route
            path={panel}
            element={
              <RequireRole role={role}>
                <p>table</p>
              </RequireRole>
            }
          />
          <Route path="/account" element={<p>cabinet</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const noAccess = (): HTMLElement | null =>
  screen.queryByRole('heading', { name: strings.admin.noAccess.title })

describe('RequireRole', () => {
  it('lets the manager through', () => {
    renderPanel(authStub({ roles: ['INVENTORY_MANAGER'] }))

    expect(screen.getByText('table')).toBeTruthy()
    expect(noAccess()).toBeNull()
  })

  it('shows the screen to a signed-in customer who bookmarked the URL — and stays on the address', () => {
    renderPanel(authStub())

    expect(noAccess()).toBeTruthy()
    expect(screen.queryByText('table')).toBeNull()
    expect(screen.getByTestId('address').textContent).toBe(PANEL)
  })

  /** The sentence the requirements ask for: a role changed in Keycloak needs a new sign-in. */
  it('says what to do about a role that has just changed', () => {
    renderPanel(authStub())

    expect(screen.getByText(strings.admin.noAccess.hint)).toBeTruthy()
    expect(
      screen.getByRole('link', { name: strings.admin.noAccess.toAccount }).getAttribute('href'),
    ).toBe('/account')
  })

  it('waits for the silent check instead of saying "no access" too early', () => {
    renderPanel(authStub({ status: 'checking', user: null }))

    expect(screen.getByText(strings.auth.checking)).toBeTruthy()
    expect(noAccess()).toBeNull()
  })

  /** Signing the visitor in is `RequireAuth`'s job, one layer above; this guard never does it. */
  it('does not start a sign-in of its own', () => {
    const auth = authStub({ user: null })
    renderPanel(auth)

    expect(noAccess()).toBeTruthy()
    expect(auth.signIn).not.toHaveBeenCalled()
  })

  /**
   * The second panel is guarded by the same rule, not by a copy of it: `ORDER_MANAGER` opens
   * `/account/manage/orders` and nothing else does.
   */
  it('keeps the orders panel from a manager of another role', () => {
    renderPanel(authStub({ roles: ['INVENTORY_MANAGER'] }), ORDERS, 'ORDER_MANAGER')

    expect(noAccess()).toBeTruthy()
    expect(screen.queryByText('table')).toBeNull()
    // …and the address is still the one they typed: the screen explains, it does not hide.
    expect(screen.getByTestId('address').textContent).toBe(ORDERS)
  })

  it('lets the orders manager into the orders panel', () => {
    renderPanel(authStub({ roles: ['ORDER_MANAGER'] }), ORDERS, 'ORDER_MANAGER')

    expect(screen.getByText('table')).toBeTruthy()
    expect(noAccess()).toBeNull()
  })
})
