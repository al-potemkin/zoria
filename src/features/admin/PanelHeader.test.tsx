import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { PanelHeader } from '@/features/admin/PanelHeader'
import { AuthContext, type AuthValue } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The first line of a management panel. Three of the owner's requests on 2026-12-04 and 05 were about
 * this one line («добавь разделитель после заголовка как после Кабинета, убери кнопку Кабинет», and
 * then «разделитель … почему-то такой короткий»), and a look at the page proves only that the text is
 * there — so what is tested is the three decisions: the title line carries the hairline the cabinet's
 * carries and spans the width the cabinet's spans, the line no longer offers a way to the cabinet,
 * and it still offers the two panels the manager is not standing on.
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

const allRoles = ['PRODUCT_MANAGER', 'INVENTORY_MANAGER', 'ORDER_MANAGER']

function renderHeader(path: string, roles: string[] = allRoles): void {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthContext.Provider value={authStub(roles)}>
        <PanelHeader title={strings.admin.products.title} />
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

const title = () => screen.getByRole('heading', { level: 1, name: strings.admin.products.title })

/** The row the title and the panel switcher stand on — the element that wears the separator. */
const titleRow = () => title().parentElement

describe('PanelHeader', () => {
  it('rules the whole width of the page under its title, the way the cabinet does', () => {
    renderHeader('/account/manage/products')

    // `AccountPage` says the same thing with `border-b border-sand pb-2`; a "looks like the
    // cabinet" is only worth having as long as it is the same declaration.
    const row = titleRow()
    expect(row?.className).toContain('border-b')
    expect(row?.className).toContain('border-sand')
    expect(row?.className).toContain('pb-2')

    // And on the row rather than on the heading, which is the difference between a separator and a
    // short one: the title shares this line with the switcher, so it is a flex item, and a flex item
    // is as wide as its word — the hairline stopped there (owner: «почему-то такой короткий»). On the
    // cabinet the title is a block of its own, and the rule there spans the page.
    expect(title().className).not.toContain('border-b')
    expect(row?.className).toContain('justify-between')
  })

  it('offers no way to the cabinet from a panel (owner request)', () => {
    renderHeader('/account/manage/products')

    expect(screen.queryByRole('link', { name: strings.nav.account })).toBeNull()
  })

  it('offers the two panels the manager is not standing on', () => {
    renderHeader('/account/manage/products')

    expect(screen.getByRole('link', { name: strings.admin.tabs.INVENTORY_MANAGER })).toHaveAttribute(
      'href',
      '/account/manage/stock',
    )
    expect(screen.getByRole('link', { name: strings.admin.tabs.ORDER_MANAGER })).toHaveAttribute(
      'href',
      '/account/manage/orders',
    )
    expect(screen.queryByRole('link', { name: strings.admin.tabs.PRODUCT_MANAGER })).toBeNull()
  })

  it('says nothing about panels where there is only one panel to go to', () => {
    renderHeader('/account/manage/products', ['PRODUCT_MANAGER', 'INVENTORY_MANAGER'])

    expect(
      screen.getByRole('link', { name: strings.admin.tabs.INVENTORY_MANAGER }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: strings.admin.tabs.ORDER_MANAGER }),
    ).toBeNull()
  })
})
