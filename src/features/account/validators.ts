import { strings } from '@/lib/strings'
import type { ProfileView } from './mappers'

/**
 * The one rule the requirements fix for the cabinet: a phone is «+» and from 8 to 12 digits.
 * Checkout has its own, stricter rule (`+380` and 9 digits) — that is the delivery phone of an
 * order; this one is the customer's own contact, and a customer may keep a foreign number here.
 */
export const phonePattern = /^\+\d{8,12}$/

/**
 * Every field of the profile is optional in the contract, so an empty value is never a
 * mistake — it is skipped. Apart from the phone there is no client-side rule: the gateway
 * checks the email format and the lengths, answers `400` with `errors[]`, and those messages
 * are shown under the field they name (AGENTS.md §6).
 */
export function isPhoneValid(value: string): boolean {
  const trimmed = value.trim()
  return trimmed === '' || phonePattern.test(trimmed)
}

export type ProfileFieldErrors = Partial<Record<keyof ProfileView, string>>

export function validateProfile(draft: ProfileView): ProfileFieldErrors {
  return isPhoneValid(draft.phone) ? {} : { phone: strings.account.phoneError }
}

/*
 * An address has no client-side rule at all, so it has no validator: nothing in it is required,
 * a half-filled one is the customer's business, clearing it is allowed, and the gateway answers
 * `400 errors[]` for anything it does not accept. Writing a function that always returns
 * `{}` would only hide that decision.
 */
