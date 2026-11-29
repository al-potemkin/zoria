import { emptyDeliveryForm, recipientPhonePattern, type DeliveryForm } from '@/features/checkout/schema'
import type { OrderItemRequestDto, OrderRequestDto } from '@/features/checkout/api'
import type { CartLineView } from '@/features/cart/mappers'
import type { CabinetView } from '@/features/account/mappers'

/**
 * Cart lines + the delivery form → the order payload.
 *
 * The browser sends **intent only**: variant SKU and quantity. Prices never travel — the
 * backend recalculates the total from its own catalogue (AGENTS.md §7, api-contracts).
 */
export function toOrderRequest(lines: CartLineView[], delivery: DeliveryForm): OrderRequestDto {
  const items: OrderItemRequestDto[] = lines.map((line) => ({
    sku: line.sku,
    quantity: line.quantity,
  }))

  return {
    items,
    delivery: {
      recipientName: delivery.recipientName,
      recipientPhone: delivery.recipientPhone,
      city: delivery.city,
      address: delivery.address,
    },
  }
}

/**
 * Prefill from `GET /api/users/me`: name = first + last, phone, and the saved address.
 *
 * The cabinet accepts any `+`-prefixed number, the order contract only `+380` + 9 digits.
 * A stored phone that would be rejected is left out, so the user is not forced to fix a
 * field they never touched (and the hint explains what the field wants).
 */
export function toDeliveryDefaults(cabinet: CabinetView | null | undefined): DeliveryForm {
  if (cabinet === null || cabinet === undefined) return emptyDeliveryForm

  const { profile, address } = cabinet
  const name = [profile.firstName, profile.lastName].map((part) => part.trim()).filter(Boolean).join(' ')

  return {
    ...emptyDeliveryForm,
    recipientName: name,
    recipientPhone: recipientPhonePattern.test(profile.phone) ? profile.phone : '',
    city: address.city,
    address: address.addressLine,
  }
}

/** A stable string of the payload: same text means the same request may reuse the key. */
export function payloadSignature(payload: OrderRequestDto): string {
  return JSON.stringify(payload)
}
