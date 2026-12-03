import { Price } from '@/components/ui/Price'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import type { OrderItemView } from '@/features/orders/mappers'

/**
 * The items of the order, straight from `items[]` (requirements §1): the name, volume, price
 * and quantity the customer agreed to *at that moment*. The catalogue is not consulted — an
 * order must keep reading the way it read when it was placed, even if the perfume has since
 * been renamed or repriced (AGENTS.md §7). No images: the snapshot has none.
 */
export function OrderItems({ items }: { items: OrderItemView[] }) {
  return (
    <section aria-labelledby="order-items" className="mt-8">
      <h2 id="order-items" className="text-base uppercase tracking-[0.2em] text-muted">
        {strings.order.items}
      </h2>

      {items.length === 0 ? (
        <p className="mt-2 text-sm text-muted">{strings.common.notSpecified}</p>
      ) : (
        <ul className="mt-2">
          {items.map((item, index) => (
            // A line without a SKU still has to be keyed, and the response keeps its order.
            <li
              key={item.sku || `${index}`}
              className="flex flex-wrap items-baseline gap-x-8 gap-y-1 border-t border-sand py-4 first:border-t-0"
            >
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-serif text-lg leading-snug">
                  {item.name || strings.common.notSpecified}
                </p>
                {/* Each fact of the line gets its own element: a screen reader reads them one
                    after another, and a line that says «нет данных» for one does not hide the
                    other. */}
                <p className="mt-1 flex flex-wrap items-baseline gap-x-2 text-sm text-muted">
                  <span>
                    {item.volumeMl === null
                      ? strings.common.notSpecified
                      : strings.order.volume.replace('{volume}', String(item.volumeMl))}
                  </span>
                  {/* A decoration between two facts of the line, not a third fact. */}
                  <span aria-hidden="true">·</span>
                  <span>
                    {strings.order.sku}:{' '}
                    <span className="text-ink">{item.sku || strings.common.notSpecified}</span>
                  </span>
                </p>
              </div>

              <div className="ml-auto text-right">
                <Price value={item.lineTotal} className="block text-base" />
                {/* How the sum was made — the unit price and the number of units the order
                    carries, never recomputed here. */}
                <p className="mt-1 text-xs text-muted">
                  {item.quantity === null || item.unitPrice === null
                    ? strings.common.notSpecified
                    : strings.order.linePrice
                        .replace('{quantity}', String(item.quantity))
                        .replace('{price}', formatPrice(item.unitPrice))}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
