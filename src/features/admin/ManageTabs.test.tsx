import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ManageTabs, ManagerSection } from '@/features/admin/ManageTabs'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The «Управление» block (requirements, "Roles and Navigation"): one entry per role, nothing at
 * all for a customer. The warehouse (F10b) and the orders panel (F10c) are built; the product panel
 * (F10a) is still ahead of us, so a role whose panel is not built is listed in `navigation.ts` but
 * not offered.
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

  it('offers only the panels this build has, whatever else the token carries', () => {
    renderWith(['INVENTORY_MANAGER', 'PRODUCT_MANAGER', 'ORDER_MANAGER'])

    expect(stockTab()).toBeTruthy()
    expect(ordersTab()).toBeTruthy()
    expect(screen.queryByRole('link', { name: strings.admin.tabs.PRODUCT_MANAGER })).toBeNull()
  })

  /** The path segment is the owner's, not a detail of this file: a bookmark must keep working. */
  it('points every built panel at the URL of the requirements', () => {
    renderWith(['INVENTORY_MANAGER', 'ORDER_MANAGER'])

    expect(stockTab().getAttribute('href')).toBe('/account/manage/stock')
    expect(ordersTab().getAttribute('href')).toBe('/account/manage/orders')
  })

  it('stays silent for a role whose panel is not built yet', () => {
    renderWith(['PRODUCT_MANAGER'])

    expect(screen.queryByText(strings.admin.sectionTitle)).toBeNull()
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
