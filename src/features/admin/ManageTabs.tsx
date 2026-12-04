import { Link, NavLink, useLocation } from 'react-router'
import { buttonClass } from '@/components/ui/button-styles'
import { panelsForRoles } from '@/features/admin/navigation'
import { useAuth } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The links between the management panels (requirements, "Navigation"): one link per role the token
 * carries, each one a real URL under the cabinet, on the page of every panel. On a wide screen they
 * sit on the same line as the panel's own title, right aligned (owner request, 2026-12-04: «Кнопки
 * «Товары» «Остатки» «Заказы» … на одном уровне с «Товары» с выравниванием по правой стороне» — see
 * `PanelHeader`); from `md` down, where the site header collapses into a burger, they are rows of
 * that burger instead — same owner, one day later: «переключатель … спрячь в бургер-меню». Which of
 * the two is a decision for the page and the header; `variant` is how they pass it down here.
 *
 * The panel being read is not offered (owner request, same pass: «Показывать только 2 кнопки из 3,
 * потому что третья лишняя»). It is matched by `to`, not by index, because the panels are addressed
 * by `to` everywhere else: a fourth panel must not mean counting buttons here.
 *
 * A customer who types the URL is turned away at the route (`RequireRole`, F10b), which is the one
 * place a refusal can say so honestly.
 */
export function ManageTabs({ variant = 'link' }: { variant?: 'link' | 'block' }) {
  const { roles } = useAuth()
  const { pathname } = useLocation()
  const panels = panelsForRoles(roles)

  if (panels.length < 2) return null

  const shown = panels.filter((panel) => panel.to !== pathname)

  return (
    <nav
      aria-label={strings.admin.tabs.label}
      className={variant === 'block' ? 'flex flex-col items-start gap-3' : 'flex items-center'}
    >
      {shown.map((panel) =>
        variant === 'block' ? (
          // Inside the burger every row is a block already; the row keeps the type and the 44 px of
          // the links it stands next to (`Header`'s own `linkClass`) rather than a tab's underline,
          // which would mean "a section of this page" here.
          <Link key={panel.to} to={panel.to} className={buttonClass('bare')}>
            {panel.label}
          </Link>
        ) : (
          <NavLink
            key={panel.to}
            to={panel.to}
            className={({ isActive }: { isActive: boolean }) =>
              `inline-flex min-h-11 items-center px-3 text-sm uppercase tracking-[0.14em] transition-colors hover:text-ink ${
                isActive ? 'text-ink' : 'text-muted hover:text-ink'
              }`
            }
          >
            {panel.label}
          </NavLink>
        ),
      )}
    </nav>
  )
}

/**
 * The «Управление» block at the bottom of the cabinet. One role means one entry, several roles
 * mean several entries, and a customer with none of the three roles gets nothing at all — not an
 * empty heading, not a "no access" note (requirements, "Roles and Navigation").
 *
 * Here they are entries into the panels, not tabs of one: the look of the storefront's main link
 * («Смотреть каталог» on the home page), because a person leaving the cabinet for a panel is
 * navigating somewhere, not switching a view (owner request, 2026-12-02). Nothing is written under
 * the heading: which sections exist is the row of buttons, and who may open them the server
 * decides — a sentence saying so explained the permissions model to nobody (same request).
 */
export function ManagerSection() {
  const { roles } = useAuth()
  // The heading is said only when there is something under it: a panel list that is empty would
  // be a promise with nothing behind it.
  const panels = panelsForRoles(roles)
  if (panels.length === 0) return null

  return (
    <section aria-labelledby="account-manage" className="pt-8">
      <h2 id="account-manage" className="text-2xl">
        {strings.admin.sectionTitle}
      </h2>
      <div className="mt-4 flex flex-wrap gap-3">
        {panels.map((panel) => (
          <Link key={panel.role} to={panel.to} className={buttonClass('primary', 'px-6')}>
            {panel.label}
          </Link>
        ))}
      </div>
    </section>
  )
}
