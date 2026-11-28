import { useEffect, useState, type ReactNode } from 'react'
import { Check, ShoppingBag } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { strings } from '@/lib/strings'
import { useCartStore } from '@/features/cart/cart-store'
import { canAdd, type ProductVariantView, type ProductView } from '@/features/product-details/mappers'

const feedbackMs = 2000

type AddToCartButtonProps = {
  product: ProductView
  /** The resolved variant; `null` when the product has none, which cannot be added. */
  variant: ProductVariantView | null
  /**
   * One line of facts about the chosen variant (availability, SKU). It belongs to the button
   * rather than to the page: it must sit directly under it, above the status line, so the
   * sentence explaining a disabled button is never separated from it.
   */
  facts?: ReactNode
}

/**
 * Add to cart (F4). The cart is a client store keyed by variant SKU, so this button stores
 * the snapshot the cart needs to render before it is refreshed: name, brand, volume, price,
 * image. Prices are not sent anywhere — the backend is authoritative (AGENTS.md §6).
 *
 * No modal: the button confirms, the header count updates, and a refusal is announced in
 * the live region below.
 */
export function AddToCartButton({ product, variant, facts }: AddToCartButtonProps) {
  const [notice, setNotice] = useState<'idle' | 'added' | 'limit'>('idle')

  // The confirmation is temporary; the effect re-arms on every click and cleans up on unmount.
  useEffect(() => {
    if (notice === 'idle') return
    const timer = window.setTimeout(() => setNotice('idle'), feedbackMs)
    return () => window.clearTimeout(timer)
  }, [notice])

  function addToCart() {
    // `canAdd` already disabled the button; this is the same rule written for the compiler,
    // because a cart line stores a number and a priceless variant must never reach it.
    if (!variant || !variant.inStock || variant.price === null) return

    const result = useCartStore.getState().add({
      sku: variant.sku,
      productId: product.id,
      name: product.name,
      brand: product.brand,
      volumeMl: variant.volumeMl,
      price: variant.price,
      image: product.images[0] ?? null,
    })

    setNotice(result === 'line-limit-reached' ? 'limit' : 'added')
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        variant="primary"
        onClick={addToCart}
        disabled={!canAdd(variant)}
        className="w-full sm:w-auto sm:min-w-56"
      >
        {notice === 'added' ? <Check size={18} aria-hidden="true" /> : <ShoppingBag size={18} aria-hidden="true" />}
        {notice === 'added' ? strings.product.added : strings.product.add}
      </Button>

      {facts}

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
