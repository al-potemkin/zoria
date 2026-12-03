import { strings } from '@/lib/strings'
import type { OrderDeliveryView } from '@/features/orders/mappers'

/**
 * Where the order was told to go — the `delivery` of the order's own snapshot, never the
 * address saved in the profile today (AGENTS.md §7). There is no postal code in this contract;
 * there never was one to show.
 */
export function OrderDelivery({ delivery }: { delivery: OrderDeliveryView | null }) {
  const notSpecified = strings.common.notSpecified
  const fields = delivery
    ? [
        { label: strings.order.recipient, value: delivery.recipientName },
        { label: strings.order.phone, value: delivery.recipientPhone },
        { label: strings.order.city, value: delivery.city },
        { label: strings.order.address, value: delivery.address },
      ]
    : []

  return (
    <section aria-labelledby="order-delivery" className="mt-6">
      <h2 id="order-delivery" className="text-base uppercase tracking-[0.2em] text-muted">
        {strings.order.delivery}
      </h2>

      {delivery === null ? (
        <p className="mt-4 text-sm text-muted">{notSpecified}</p>
      ) : (
        <dl className="mt-4 grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {fields.map((field) => (
            <div key={field.label} className="min-w-0">
              {/* The label skin of a field name, as in the cabinet and in checkout (owner request). */}
              <dt className="text-xs uppercase tracking-[0.2em] text-muted">{field.label}</dt>
              <dd className="mt-1 text-ink">{field.value || notSpecified}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
