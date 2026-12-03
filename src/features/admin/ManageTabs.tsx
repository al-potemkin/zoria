import { Link, NavLink } from 'react-router'
import { buttonClass } from '@/components/ui/button-styles'
import { panelsForRoles } from '@/features/admin/navigation'
import { useAuth } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The role tabs of the management panels (requirements, "Navigation"): one tab per role the token
 * carries, each one a real URL under the cabinet, on the page of every panel. `NavLink` supplies
 * `aria-current`, so the active tab is stated in words and not only by an underline.
 *
 * One panel means no bar at all (owner request, 2026-12-02: the lone «Склад» on the warehouse page
 * was a button to the page the manager was already standing in). Two roles mean two tabs, and then
 * the bar is the only way between them that does not go back through the cabinet.
 */
export function ManageTabs() {
  const { roles } = useAuth()
  const panels = panelsForRoles(roles)

  if (panels.length < 2) return null

  return (
    <nav aria-label={strings.admin.tabs.label} className="-mx-2 flex flex-wrap gap-x-2">
      {panels.map((panel) => (
        <NavLink
          key={panel.role}
          to={panel.to}
          className={({ isActive }: { isActive: boolean }) =>
            `inline-flex min-h-11 items-center border-b-2 border-transparent px-2 text-sm transition-colors hover:text-accent ${
              isActive ? 'border-accent text-ink' : 'text-muted'
            }`
          }
        >
          {panel.label}
        </NavLink>
      ))}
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
