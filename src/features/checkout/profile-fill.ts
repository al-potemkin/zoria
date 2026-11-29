import type { ProfileDto, ProfileRequest } from '@/features/account/api'
import { toAddressView, toProfileRequest, toProfileView, type AddressView, type ProfileView } from '@/features/account/mappers'
import type { OrderDto } from '@/features/orders/api'

/**
 * After a successful order the order snapshot is the freshest contact data the app has.
 * Only **empty** profile fields are filled from it (AGENTS.md §7): a value the user typed in
 * the cabinet is never overwritten, and anything the order does not carry stays as it was.
 *
 * `recipientName` is one string in the contract, so it is split at the **first** space:
 * the first word becomes `firstName`, the rest becomes `lastName`.
 */
export function splitRecipientName(full: string): { firstName: string; lastName: string } {
  const trimmed = full.trim()
  const cut = trimmed.indexOf(' ')

  if (cut <= 0) return { firstName: trimmed, lastName: '' }

  return { firstName: trimmed.slice(0, cut), lastName: trimmed.slice(cut + 1).trim() }
}

export type ProfileFill = {
  request: ProfileRequest
  /** Field paths that would change — kept for the log/test, never shown as raw text. */
  fields: string[]
}

/**
 * What `PUT /api/users/me` should send after this order, or `null` when the profile needs no
 * change. The request is always the **complete** object (existing values and the address are
 * carried through), because that endpoint replaces the profile.
 */
export function planProfileFill(
  profile: ProfileDto | null | undefined,
  order: OrderDto,
): ProfileFill | null {
  const sourceProfile = toProfileView(profile ?? undefined)
  const sourceAddress = toAddressView(profile?.address ?? null)
  const delivery = order.delivery ?? {}

  const name = splitRecipientName(delivery.recipientName ?? '')

  const nextProfile: ProfileView = {
    firstName: fill(sourceProfile.firstName, name.firstName),
    lastName: fill(sourceProfile.lastName, name.lastName),
    // No order carries an e-mail, so the stored one is always kept.
    email: sourceProfile.email,
    phone: fill(sourceProfile.phone, (delivery.recipientPhone ?? '').trim()),
  }

  const nextAddress: AddressView = {
    city: fill(sourceAddress.city, (delivery.city ?? '').trim()),
    addressLine: fill(sourceAddress.addressLine, (delivery.address ?? '').trim()),
    postalCode: sourceAddress.postalCode,
    isEmpty: false,
  }
  nextAddress.isEmpty = ![nextAddress.city, nextAddress.addressLine, nextAddress.postalCode].some((value) => value.trim())

  const fields = changedFields(sourceProfile, nextProfile, sourceAddress, nextAddress)
  if (fields.length === 0) return null

  return { request: toProfileRequest(nextProfile, nextAddress), fields }
}

/** An empty field takes the order's value; a filled one wins. */
function fill(current: string, next: string): string {
  return current.trim() ? current : next
}

function changedFields(
  profile: ProfileView,
  nextProfile: ProfileView,
  address: AddressView,
  nextAddress: AddressView,
): string[] {
  const pairs = [
    ['firstName', profile.firstName, nextProfile.firstName],
    ['lastName', profile.lastName, nextProfile.lastName],
    ['phone', profile.phone, nextProfile.phone],
    ['address.city', address.city, nextAddress.city],
    ['address.addressLine', address.addressLine, nextAddress.addressLine],
  ] as const

  return pairs.filter(([, before, after]) => before.trim() !== after.trim()).map(([path]) => path)
}
