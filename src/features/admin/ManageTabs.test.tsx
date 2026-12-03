import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ManageTabs, ManagerSection } from '@/features/admin/ManageTabs'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The «Управление» block (requirements, "Roles and Navigation"): one entry per role, nothing at
 * all for a customer. All three panels are built now — products (F10a), the warehouse (F10b), the
 * orders panel (F10c) — so the interesting question is no longer which roles are still waiting, but
 * whether a manager is offered **only** the panels their own token names: a link to a panel the
 * gateway will answer with `403` is a door that only looks open.
 */
function authStub(roles: string[]): AuthValue {
  return {
    status: 'ready',
    configured: true,
    user: { id: 'u-1', roles },
    roles,
    failed: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
  }
}

function renderWith(roles: string[], element: ReactNode = <ManagerSection />) {
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <AuthContext.Provider value={authStub(roles)}>{element}</AuthContext.Provider>
    </MemoryRouter>,
  )
}

const stockTab = () => screen.getByRole('link', { name: strings.admin.tabs.INVENTORY_MANAGER })
const ordersTab = () => screen.getByRole('link', { name: strings.admin.tabs.ORDER_MANAGER })
const productsTab = () => screen.getByRole('link', { name: strings.admin.tabs.PRODUCT_MANAGER })

describe('ManagerSection', () => {
  it('does not exist for a customer — not even an empty heading', () => {
    renderWith([])

    expect(screen.queryByText(strings.admin.sectionTitle)).toBeNull()
    expect(screen.queryByRole('navigation', { name: strings.admin.tabs.label })).toBeNull()
  })

  it('exists for a manager and points at the panel URL of the requirements', () => {
    renderWith(['INVENTORY_MANAGER'])

    expect(screen.getByText(strings.admin.sectionTitle)).toBeTruthy()
    expect(stockTab().getAttribute('href')).toBe('/account/manage/stock')
  })

  it('wears the look of the storefront’s main link, not of a tab (owner request)', () => {
    renderWith(['INVENTORY_MANAGER'])

    // The accent fill of `buttonClass('primary')` — what «Смотреть каталог» on the home page
    // wears. A class assertion is the only way to name a look without a browser.
    expect(stockTab().className).toContain('bg-accent')
    expect(stockTab().className).toContain('text-ivory')
  })

  it('offers every panel the token names', () => {
    renderWith(['INVENTORY_MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER'])

    expect(stockTab()).toBeTruthy()
    expect(ordersTab()).toBeTruthy()
    expect(productsTab()).toBeTruthy()
  })

  /**
   * The one a manager actually has most of the time. AGENTS.md §7: hiding is not security — the route
   * guard and the gateway are what stop a customer-manager from opening the warehouse — but a cabinet
   * that offers a link it knows will be refused is a lie about the person's own access.
   */
  it('offers no panel the token did not name', () => {
    renderWith(['PRODUCT_MANAGER'])

    expect(productsTab()).toBeTruthy()
    expect(screen.queryByRole('link', { name: strings.admin.tabs.INVENTORY_MANAGER })).toBeNull()
    expect(screen.queryByRole('link', { name: strings.admin.tabs.ORDER_MANAGER })).toBeNull()
  })

  /** The path segment is the owner's, not a detail of this file: a bookmark must keep working. */
  it('points every built panel at the URL of the requirements', () => {
    renderWith(['INVENTORY_MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER'])

    expect(stockTab().getAttribute('href')).toBe('/account/manage/stock')
    expect(productsTab().getAttribute('href')).toBe('/account/manage/products')
    expect(ordersTab().getAttribute('href')).toBe('/account/manage/orders')
  })

  it('takes a product manager to their own panel and calls the block «Управление»', () => {
    renderWith(['PRODUCT_MANAGER'])

    expect(screen.getByText(strings.admin.sectionTitle)).toBeTruthy()
    expect(productsTab().getAttribute('href')).toBe('/account/manage/products')
  })
})

describe('ManageTabs', () => {
  it('renders no bar where there is only one panel — a tab to the page one stands on (owner)', () => {
    const { container } = render(
      // The warehouse page with the only role whose panel is built: the lone «Склад» used to be
      // a link to this very page.
      <MemoryRouter initialEntries={['/account/manage/stock']}>
        <AuthContext.Provider value={authStub(['INVENTORY_MANAGER'])}>
          <ManageTabs />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('renders nothing where there is no panel, so a page has no empty navigation', () => {
    const { container } = render(
      <MemoryRouter>
        <AuthContext.Provider value={authStub([])}>
          <ManageTabs />
        </AuthContext.Provider>
      </MemoryRouter>,
    )

    expect(container).toBeEmptyDOMElement()
  })
})
