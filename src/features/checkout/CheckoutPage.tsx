import { Page } from '@/components/layout/Page'
import { strings } from '@/lib/strings'

/** F7: prefill from the profile, delivery form, idempotent order creation. */
export function CheckoutPage() {
  return (
    <Page>
      <h1 className="text-3xl">{strings.pages.checkout.title}</h1>
      <p className="mt-3 text-muted">{strings.pages.checkout.note}</p>
    </Page>
  )
}
