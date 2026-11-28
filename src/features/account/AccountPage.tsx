import { Page } from '@/components/layout/Page'
import { Button } from '@/components/ui/Button'
import { ErrorState } from '@/components/ui/ErrorState'
import { AddressCard } from '@/features/account/AddressCard'
import { OrderHistory } from '@/features/account/OrderHistory'
import { ProfileCard } from '@/features/account/ProfileCard'
import { useCabinet } from '@/features/account/queries'
import { useAuth } from '@/lib/auth/context'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/**
 * The cabinet: profile, address, order history, sign out. One page for customers and managers
 * alike — the role-dependent «Управление» section is phase F10 and must not be built before the
 * owner says so (AGENTS.md §7), so this page has no role logic at all.
 *
 * The profile read decides whether the two cards can be shown; the order history is a different
 * service and a different failure, so it keeps its own loading and error states.
 */
export function AccountPage() {
  const cabinet = useCabinet()
  const { signOut } = useAuth()
  const showError = cabinet.error ? toAppError(cabinet.error) : null

  return (
    <Page>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-sand pb-2">
        <h1 className="text-3xl">{strings.account.title}</h1>
        <Button variant="bare" onClick={() => signOut()}>
          {strings.auth.signOut}
        </Button>
      </div>

      {showError ? (
        <ErrorState
          topRule={false}
          message={showError.message}
          traceId={showError.traceId}
          onRetry={() => void cabinet.refetch()}
        />
      ) : (
        <>
          <ProfileCard cabinet={cabinet.data} isLoading={cabinet.isPending} />
          <AddressCard cabinet={cabinet.data} isLoading={cabinet.isPending} />
        </>
      )}

      <OrderHistory />
    </Page>
  )
}
