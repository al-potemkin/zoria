import { NavLink } from 'react-router'
import { panelsForRoles } from '@/features/admin/navigation'
import { useAuth } from '@/lib/auth/context'
import { strings } from '@/lib/strings'

/**
 * The role tabs of the management section (requirements, "Navigation"): one tab per role the
 * token carries, each one a real URL under the cabinet. `NavLink` supplies `aria-current`, so
 * the active tab is stated in words and not only by an underline.
 *
 * Two places render it and they are deliberately not two components: the «Управление» block in
 * the cabinet and the bar at the top of every panel list the same links, so they must look and
 * behave the same.
 */
export function ManageTabs() {
  const { roles } = useAuth()
  const panels = panelsForRoles(roles)

  if (panels.length === 0) return null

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
 * The «Управление» block at the bottom of the cabinet. One role means one tab, several roles
 * mean several tabs, and a customer with none of the three roles gets nothing at all — not an
 * empty heading, not a "no access" note (requirements, "Roles and Navigation").
 */
export function ManagerSection() {
  const { roles } = useAuth()
  // The heading is said only when there is something under it: `ManageTabs` renders nothing for
  // a role with no panel, and an empty «Управление» would be a promise with nothing behind it.
  if (panelsForRoles(roles).length === 0) return null

  return (
    <section aria-labelledby="account-manage" className="pt-8">
      <h2 id="account-manage" className="text-2xl">
        {strings.admin.sectionTitle}
      </h2>
      <p className="mt-1 text-sm text-muted">{strings.admin.sectionHint}</p>
      <div className="mt-3">
        <ManageTabs />
      </div>
    </section>
  )
}
