import { useEffect, useState } from 'react'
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
}

/**
 * Add to cart (F4). The cart is a client store keyed by variant SKU, so this button stores
 * the snapshot the cart needs to render before it is refreshed: name, brand, volume, price,
 * image. Prices are not sent anywhere — the backend is authoritative (AGENTS.md §6).
 *
 * No modal: the button confirms, the header count updates, and a refusal is announced in
 * the live region below.
 */
export function AddToCartButton({ product, variant }: AddToCartButtonProps) {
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
    // The wrapper owns the width and the button fills it: below `lg` it takes the whole
    // price line, from `lg` it is a fixed 18rem pushed to the right edge — so the button is
    // the wide control on the right, and it stays there when the line has to wrap.
    <div className="flex w-full flex-col items-start gap-2 lg:ml-auto lg:w-72">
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
