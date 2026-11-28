import { selectCartCount, useCartStore } from '@/features/cart/cart-store'
import { pluralRu } from '@/lib/plural'
import { strings } from '@/lib/strings'

/**
 * The number in the header (requirements §1: «cart (with item count)»). It counts what the
 * cart holds — including a line whose stock has run out, because that line is still the
 * user's and has to be dealt with. Counts are read from the store only, so the header never
 * causes a request and works anonymously.
 */
export function CartCount() {
  const count = useCartStore(selectCartCount)
  if (count === 0) return null

  const phrase = `${count} ${pluralRu(count, strings.nav.cartCountForms)}`

  return (
    <>
      {/* The leading space is the separator between the link text and the phrase; without
          it the accessible name comes out as «Корзина3 товара в корзине». */}
      {' '}
      {/* The digit is decorative next to the link text; the phrase below says it in words. */}
      <span aria-hidden="true" className="ml-1 inline-flex min-w-5 items-center justify-center rounded-sm bg-accent px-1 text-xs text-ivory">
        {count}
      </span>
      <span className="sr-only">{strings.nav.cartCount.replace('{phrase}', phrase)}</span>
    </>
  )
}
