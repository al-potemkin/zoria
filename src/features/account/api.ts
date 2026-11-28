import { apiRequest } from '@/lib/api'
import type { components } from '@/types/api/user-service'

/**
 * The user-service calls of the cabinet (AGENTS.md §7: the profile and the address come from
 * here, never from token claims). The DTOs are the generated types of
 * `docs/backend/openapi/user-service.json`; that spec marks every field optional, so
 * `mappers.ts` treats each one as possibly missing.
 *
 * There is no DELETE anywhere in the contract — an address is written, never deleted.
 */
export type ProfileDto = components['schemas']['ProfileResponse']
export type AddressDto = NonNullable<ProfileDto['address']>
export type AddressRequest = components['schemas']['AddressRequest']
export type ProfileRequest = components['schemas']['UpdateProfileRequest']

export function fetchProfile(signal?: AbortSignal): Promise<ProfileDto> {
  return apiRequest<ProfileDto>('/api/users/me', { signal })
}

/**
 * Always the complete object: the gateway treats this PUT as the new state of the profile, so a
 * field left out risks being cleared. The cabinet edits name, email and phone here; the address
 * travels along unchanged because it has its own endpoint (AGENTS.md §7, same rule as the
 * post-order profile fill).
 */
export function updateProfile(body: ProfileRequest, signal?: AbortSignal): Promise<ProfileDto> {
  return apiRequest<ProfileDto>('/api/users/me', { method: 'PUT', body, signal })
}

/**
 * One address write. "Clear" sends an empty `AddressRequest`, because the contract has no
 * DELETE, no null and no unset marker — an object with no fields is the only value the spec
 * allows for "nothing". The profile is refetched afterwards rather than the card hiding the
 * address on its own, so whatever the backend decided is what the customer sees.
 * Whether `{}` really clears is question Q21 in `docs/progress.md`.
 */
export function updateAddress(body: AddressRequest, signal?: AbortSignal): Promise<void> {
  return apiRequest<void>('/api/users/me/address', { method: 'PUT', body, signal }).then(
    () => undefined,
  )
}
