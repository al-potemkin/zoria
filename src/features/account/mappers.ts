import type { AddressDto, AddressRequest, ProfileDto, ProfileRequest } from './api'

/**
 * A view model of one's own profile: always four strings, because every field of the contract is
 * optional and an empty profile is a normal first visit, not an error. The form works with this,
 * never with the DTO.
 */
export type ProfileView = {
  firstName: string
  lastName: string
  email: string
  phone: string
}

/** Same for the address. `isEmpty` is what decides between the values and «адрес ещё не сохранён». */
export type AddressView = {
  city: string
  addressLine: string
  postalCode: string
  isEmpty: boolean
}

/** What the address form edits — `isEmpty` is derived, never typed. */
export type AddressForm = {
  city: string
  addressLine: string
  postalCode: string
}

/** What the cabinet shows: the four name fields and the address, both as view models. */
export type CabinetView = { profile: ProfileView; address: AddressView }

/**
 * The shape stored under `accountKeys.profile()`. One function so every writer (the cabinet,
 * a profile save, the post-order fill) puts the same shape in the cache.
 */
export const toCabinetView = (dto: ProfileDto): CabinetView => ({
  profile: toProfileView(dto),
  address: toAddressView(dto.address),
})

export const emptyProfile: ProfileView = { firstName: '', lastName: '', email: '', phone: '' }
export const emptyAddress: AddressView = { city: '', addressLine: '', postalCode: '', isEmpty: true }

export const emptyAddressForm: AddressForm = { city: '', addressLine: '', postalCode: '' }

/** The three lines of an address, without the derived flag. */
export const toAddressForm = (address: AddressForm | AddressView): AddressForm => ({
  city: address.city,
  addressLine: address.addressLine,
  postalCode: address.postalCode,
})

const text = (value?: string): string => value ?? ''

export function toProfileView(dto?: ProfileDto): ProfileView {
  if (!dto) return emptyProfile
  return {
    firstName: text(dto.firstName),
    lastName: text(dto.lastName),
    email: text(dto.email),
    phone: text(dto.phone),
  }
}

export function toAddressView(dto?: AddressDto | null): AddressView {
  if (!dto) return emptyAddress
  const view = {
    city: text(dto.city),
    addressLine: text(dto.addressLine),
    postalCode: text(dto.postalCode),
    isEmpty: false,
  }
  // A saved address whose every line is blank reads as no address at all: showing three «Не
  // указано» under a heading would only repeat what the empty state says.
  view.isEmpty = view.city === '' && view.addressLine === '' && view.postalCode === ''
  return view
}

/**
 * The complete object for `PUT /api/users/me`. Four name fields always present (blank stays
 * blank, it is never left out), and the address carried through exactly as it was read, so a
 * profile save cannot lose it.
 */
export function toProfileRequest(profile: ProfileView, address: AddressView): ProfileRequest {
  return {
    firstName: profile.firstName.trim(),
    lastName: profile.lastName.trim(),
    email: profile.email.trim(),
    phone: profile.phone.trim(),
    address: toAddressRequest(address),
  }
}

/** An address with nothing in it becomes an empty object — the only «nothing» the spec has. */
export function toAddressRequest(address: AddressForm): AddressRequest {
  const request: AddressRequest = {
    city: address.city.trim(),
    addressLine: address.addressLine.trim(),
    postalCode: address.postalCode.trim(),
  }
  if (toAddressView(request).isEmpty) return {}
  return request
}
