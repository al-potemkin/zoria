import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Header } from '@/components/layout/Header'
import { useCartStore, type NewCartLine } from '@/features/cart/cart-store'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The header only asks the auth context for the session and calls its actions, so a plain
 * value is enough — no Keycloak, no redirects (the flow itself is tested in `auth/`).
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

function renderHeader(auth: AuthValue = authStub()): AuthValue {
  render(
    <AuthContext.Provider value={auth}>
      <Header />
    </AuthContext.Provider>,
    { wrapper },
  )
  return auth
}

const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter>{children}</MemoryRouter>

const line = (sku: string, quantity = 1): NewCartLine => ({
  sku,
  productId: `p-${sku}`,
  name: `Арома ${sku}`,
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: null,
  quantity,
})

/** The header renders the cart link twice (desktop row + mobile panel). */
const cartLinks = () => screen.getAllByRole('link', { name: new RegExp(strings.nav.cart) })

/** Store writes outside a React event still have to be announced inside `act`. */
function changeCart(mutate: () => void): void {
  act(mutate)
}

beforeEach(() => {
  localStorage.clear()
  useCartStore.setState({ lines: [] })
})

describe('Header cart count', () => {
  it('shows nothing until the cart holds something', () => {
    renderHeader()

    for (const link of cartLinks()) expect(link).toHaveAccessibleName(strings.nav.cart)
  })

  it('counts the items of all lines and says it in words for assistive tech', () => {
    changeCart(() => {
      useCartStore.getState().add(line('a', 2))
      useCartStore.getState().add(line('b'))
    })

    renderHeader()

    for (const link of cartLinks()) {
      expect(link).toHaveTextContent('3')
      expect(link).toHaveAccessibleName(`${strings.nav.cart} 3 товара в корзине`)
    }
  })

  it('drops the count when the last line is removed', async () => {
    changeCart(() => useCartStore.getState().add(line('a')))

    renderHeader()
    expect(cartLinks()[0]).toHaveTextContent('1')

    changeCart(() => useCartStore.getState().remove('a'))

    await waitFor(() => {
      for (const link of cartLinks()) expect(link).toHaveAccessibleName(strings.nav.cart)
    })
  })
})

describe('Header auth actions', () => {
  /** Every header action is rendered twice: the desktop row and the mobile panel. */
  const buttons = (name: string) => screen.getAllByRole('button', { name })

  it('offers sign-in and registration to an anonymous visitor', () => {
    const auth = renderHeader()

    expect(screen.queryByRole('link', { name: strings.nav.account })).toBeNull()
    expect(buttons(strings.auth.signIn)).toHaveLength(2)
    expect(buttons(strings.auth.signUp)).toHaveLength(2)

    fireEvent.click(buttons(strings.auth.signIn)[0])
    expect(auth.signIn).toHaveBeenCalledTimes(1)

    fireEvent.click(buttons(strings.auth.signUp)[0])
    expect(auth.signUp).toHaveBeenCalledTimes(1)
  })

  it('offers the cabinet and a way out to a signed-in customer', () => {
    const auth = renderHeader(
      authStub({ user: { id: 'sub-1', roles: ['ORDER_MANAGER'] }, roles: ['ORDER_MANAGER'] }),
    )

    expect(screen.queryByRole('button', { name: strings.auth.signIn })).toBeNull()
    for (const link of screen.getAllByRole('link', { name: strings.nav.account })) {
      expect(link).toHaveAttribute('href', '/account')
    }

    fireEvent.click(buttons(strings.auth.signOut)[0])
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })
})
