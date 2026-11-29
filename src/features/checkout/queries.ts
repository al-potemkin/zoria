import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { accountKeys, cabinetOptions } from '@/features/account/queries'
import { fetchProfile, updateProfile } from '@/features/account/api'
import { toCabinetView } from '@/features/account/mappers'
import { useCartStore } from '@/features/cart/cart-store'
import { createOrder, type OrderRequestDto } from '@/features/checkout/api'
import { planProfileFill } from '@/features/checkout/profile-fill'
import { orderKeys } from '@/features/orders/queries'
import type { OrderDto } from '@/features/orders/api'

/** The cache entry the delivery form prefills from — the same one the cabinet reads. */
export const checkoutProfileOptions = cabinetOptions()

type CreateArgs = { payload: OrderRequestDto; idempotencyKey: string }

/**
 * Submits the order.
 *
 * The cart is cleared **only** in `onSuccess`, i.e. only for `201 Created`. Every failure
 * path (`400` with field errors, `409` not enough stock, `401`, `5xx`, network) leaves the
 * cart and the filled form untouched, so nothing the user typed or collected is lost.
 */
export function useCreateOrder() {
  const queryClient = useQueryClient()
  const clearCart = useCartStore((state) => state.clear)

  return useMutation<OrderDto, Error, CreateArgs>({
    mutationFn: ({ payload, idempotencyKey }) => createOrder(payload, idempotencyKey),
    onSuccess: (order) => {
      clearCart()
      queryClient.invalidateQueries({ queryKey: orderKeys.all })
      void rememberOrderContact(queryClient, order)
    },
  })
}

/**
 * A created order knows the buyer's contact data better than an old profile does. This is a
 * courtesy step after `201`: it reads the profile, fills only the empty fields and sends one
 * complete `PUT /api/users/me`. Any failure here is swallowed on purpose — the order already
 * exists and the user must see the order, not an error about the profile.
 */
async function rememberOrderContact(queryClient: QueryClient, order: OrderDto): Promise<void> {
  try {
    const profile = await fetchProfile()
    const fill = planProfileFill(profile, order)
    if (!fill) return

    const updated = await updateProfile(fill.request)
    queryClient.setQueryData(accountKeys.profile(), toCabinetView(updated))
  } catch {
    // The order stands; the cabinet will simply offer the values again next time.
  }
}
