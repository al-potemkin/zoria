import { Page } from '@/components/layout/Page'
import { ErrorState } from '@/components/ui/ErrorState'
import { ManagerSection } from '@/features/admin/ManageTabs'
import { AddressCard } from '@/features/account/AddressCard'
import { OrderHistory } from '@/features/account/OrderHistory'
import { ProfileCard } from '@/features/account/ProfileCard'
import { useCabinet } from '@/features/account/queries'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/**
 * The cabinet: profile, address, order history and — for an employee with a manager role — the
 * «Управление» block (F10). The block decides for itself whether it exists: a customer carries no
 * role in the token and sees this page exactly as before (AGENTS.md §7). The panels themselves are
 * separate routes; the block only names them.
 *
 * The profile read decides whether the two cards can be shown; the order history is a different
 * service and a different failure, so it keeps its own loading and error states.
 *
 * Signing out lives in the header, next to the way into this page — one button in the page
 * itself was the same action twice (owner request).
 */
export function AccountPage() {
  const cabinet = useCabinet()
  const showError = cabinet.error ? toAppError(cabinet.error) : null

  return (
    <Page>
      {/* The title rule the catalogue set (owner request): one hairline, `pb-2` under the word. */}
      <h1 className="border-b border-sand pb-2 text-3xl">{strings.account.title}</h1>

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

      <ManagerSection />
    </Page>
  )
}
