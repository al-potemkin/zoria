import { useEffect, useState } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { strings } from '@/lib/strings'
import { useCartStore } from '@/features/cart/cart-store'
import {
  canAdd,
  toCartLine,
  type ProductVariantView,
  type ProductView,
} from '@/features/product-details/mappers'

const feedbackMs = 2000

type AddToCartButtonProps = {
  product: ProductView
  /** The resolved variant; `null` when the product has none, which cannot be added. */
  variant: ProductVariantView | null
  /**
   * The block the button belongs to. On the product page it is the wide control under the
   * volume list; in a catalogue hover panel it fills that panel.
   */
  className?: string
}

/**
 * Add to cart (F4). The cart is a client store keyed by variant SKU, so this button stores
 * the snapshot the cart needs to render before it is refreshed: name, brand, volume, price,
 * image — built by `toCartLine`, the same way the catalogue's quick-add builds it. Prices
 * are not sent anywhere; the backend is authoritative (AGENTS.md §6).
 *
 * No modal: the button confirms, the header count updates, and a refusal is announced in
 * the live region below.
 */
export function AddToCartButton({
  product,
  variant,
  className = 'lg:ml-auto lg:w-72',
}: AddToCartButtonProps) {
  const [notice, setNotice] = useState<'idle' | 'added' | 'limit'>('idle')

  // The confirmation is temporary; the effect re-arms on every click and cleans up on unmount.
  useEffect(() => {
    if (notice === 'idle') return
    const timer = window.setTimeout(() => setNotice('idle'), feedbackMs)
    return () => window.clearTimeout(timer)
  }, [notice])

  function addToCart() {
    // `canAdd` already disabled the button; `toCartLine` writes the same rule for the
    // compiler, because a cart line stores a number and a priceless variant must not reach it.
    const line = toCartLine(product, variant)
    if (!line) return

    const result = useCartStore.getState().add(line)
    setNotice(result === 'line-limit-reached' ? 'limit' : 'added')
  }

  return (
    // The wrapper owns the width, the button fills it: on the product page that is the whole
    // measure under the volume list, in a hover panel the whole panel.
    <div className={`flex w-full flex-col items-start gap-2 ${className}`}>
      <Button
        variant="primary"
        onClick={addToCart}
        disabled={!canAdd(variant)}
        className="w-full"
      >
        {notice === 'added' ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
        {notice === 'added' ? strings.product.added : strings.product.add}
      </Button>

      {/* One live region for both results; it reserves its height so nothing jumps. */}
      <p
        role="status"
        aria-live="polite"
        className={`min-h-5 text-sm ${notice === 'limit' ? 'text-danger' : 'text-muted'}`}
      >
        {notice === 'limit' ? strings.cart.lineLimitReached : ''}
      </p>
    </div>
  )
}
