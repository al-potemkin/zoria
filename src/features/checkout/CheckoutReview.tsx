import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import type { DeliveryForm } from '@/features/checkout/schema'
import { strings } from '@/lib/strings'

export type CheckoutNotice = {
  tone: 'info' | 'danger'
  title: string
  hint: string
}

type CheckoutReviewProps = {
  delivery: DeliveryForm
  notice: CheckoutNotice | null
  /** The failure of the last attempt, already turned into the app's error component. */
  failure: ReactNode
  busy: boolean
  disabled: boolean
  onEditDelivery: () => void
}

const rows: { key: keyof DeliveryForm; label: string }[] = [
  { key: 'recipientName', label: strings.checkout.fields.recipientName },
  { key: 'recipientPhone', label: strings.checkout.fields.recipientPhone },
  { key: 'city', label: strings.checkout.fields.city },
  { key: 'address', label: strings.checkout.fields.address },
]

/**
 * The confirmation step: what is about to be sent, read-only, with the one button that means
 * «Оформить заказ». Nothing here is editable — editing goes back to the form, so what the
 * user confirms is exactly what goes into the request.
 */
export function CheckoutReview({ delivery, notice, failure, busy, disabled, onEditDelivery }: CheckoutReviewProps) {
  return (
    <section aria-labelledby="checkout-review" className="content-in mt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h2 id="checkout-review" className="text-base uppercase tracking-[0.2em] text-muted">
          {strings.checkout.deliveryTitle}
        </h2>
        <Button variant="bare" className="text-sm" onClick={onEditDelivery}>
          {strings.checkout.edit}
        </Button>
      </div>

      {notice ? (
        <p
          role="status"
          className={`mt-5 border-l-2 py-1 pl-4 ${
            notice.tone === 'danger' ? 'border-danger' : 'border-gold'
          }`}
        >
          <span className="block text-sm text-ink">{notice.title}</span>
          <span className="mt-1 block text-sm text-muted">{notice.hint}</span>
        </p>
      ) : null}

      <dl className="mt-4 grid gap-4 sm:grid-cols-2">
        {rows.map(({ key, label }) => (
          <div key={key}>
            <dt className="text-xs uppercase tracking-[0.2em] text-muted">{label}</dt>
            <dd className="mt-1 text-base text-ink">{delivery[key] || strings.common.notSpecified}</dd>
          </div>
        ))}
      </dl>

      {failure}

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button variant="secondary" onClick={onEditDelivery} disabled={busy}>
          {strings.checkout.back}
        </Button>
        <Button type="submit" className="px-8" disabled={disabled} aria-busy={busy}>
          {busy ? strings.checkout.submitting : strings.checkout.submit}
        </Button>
      </div>
    </section>
  )
}
