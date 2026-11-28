import { Page } from '@/components/layout/Page'
import { strings } from '@/lib/strings'

/** F9: profile, address, order history, sign out. Managers get «Управление» only in F10. */
export function AccountPage() {
  return (
    <Page>
      <h1 className="text-3xl">{strings.pages.account.title}</h1>
      <p className="mt-3 text-muted">{strings.pages.account.note}</p>
    </Page>
  )
}
