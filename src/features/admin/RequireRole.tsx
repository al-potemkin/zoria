import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Page } from '@/components/layout/Page'
import { Skeleton } from '@/components/ui/Skeleton'
import { useAuth } from '@/lib/auth/context'
import { hasRole, type ManagerRole } from '@/lib/auth/roles'
import { strings } from '@/lib/strings'

/**
 * Route guard of the management panels (F10).
 *
 * A direct visit without the role shows «Нет доступа» and **stays** on the address — the
 * requirements ask for a screen, not a redirect, so a manager who typed the wrong panel can
 * still see why. The same screen answers a signed-in customer who bookmarked the URL.
 *
 * This is a rendering hint, not a permission: the gateway answers `403` to every call the
 * token is not entitled to, and the panels show that answer with the same text (AGENTS.md §3,
 * owner: "hiding a button in the UI is not security").
 *
 * It sits **inside** `RequireAuth`, which owns the signed-out case (Keycloak's own page, and
 * the wait for the silent check). What is left for this component is a role that is not there,
 * and the two states where there is nothing to authorize against: without a configured
 * Keycloak the section does not exist at all (requirements, "Roles and Navigation").
 */
export function RequireRole({ role, children }: { role: ManagerRole; children: ReactNode }) {
  const { status, user, roles } = useAuth()

  if (user && hasRole(roles, role)) return <>{children}</>

  if (status === 'checking') {
    return (
      <Page>
        <p role="status" className="text-muted">
          {strings.auth.checking}
        </p>
        <Skeleton className="mt-6 h-8 w-1/3" />
      </Page>
    )
  }

  return (
    <Page>
      <div className="max-w-prose">
        <h1 className="text-3xl">{strings.admin.noAccess.title}</h1>
        <p className="mt-3 text-muted">{strings.admin.noAccess.hint}</p>
        <Link
          to="/account"
          className="mt-6 inline-flex min-h-11 items-center border-b border-sand px-1 text-sm text-accent"
        >
          {strings.admin.noAccess.toAccount}
        </Link>
      </div>
    </Page>
  )
}
