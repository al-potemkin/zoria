import type { FieldPath, UseFormSetError } from 'react-hook-form'
import { toAppError } from '@/lib/errors'
import type { ProductForm } from './schema'

/**
 * How a failed create-product request reaches the person who sent it (requirements, "Server errors
 * reach the form"). The checkout form has the same rule in `checkout/formErrorMapping.ts`; this is
 * that rule for a payload with nested rows, which is where the interesting part is.
 */

/** The form's own field names, spelled the way react-hook-form spells them. */
const scalarFields = ['name', 'brand', 'description', 'gender', 'scents', 'mainImage'] as const

/**
 * `variants[0].sku` and `variants.0.sku` are the same path to two different audiences — the API
 * document and the form library. This turns the first spelling into the second.
 */
export function formPathOf(serverKey: string): string {
  return serverKey.replace(/\[(\d+)\]/g, '.$1')
}

/**
 * Is this one of ours? Matched exactly, one level into the arrays: "the server renamed a field" and
 * "the server described a row this form never rendered" look identical otherwise, and the second one
 * has to stay visible rather than be written somewhere nobody can see it.
 */
function isKnownPath(path: string): boolean {
  if ((scalarFields as readonly string[]).includes(path)) return true
  const [, head, , rest] = /^(variants|gallery)\.(\d+)(?:\.(.+))?$/.exec(path) ?? []
  if (!head) return false
  if (!rest) return true
  return head === 'gallery' ? rest === 'value' : ['sku', 'volumeMl', 'price'].includes(rest)
}

export type ProductFormFailure = {
  /** The sentence above the buttons: a conflict, a network failure, or a message with no field. */
  message: string | null
  /** Whether at least one field now carries its own message. */
  hasFieldErrors: boolean
}

/**
 * Writes the server's `errors[]` into the form and reports what is left over.
 *
 * A message with no matching field is never dropped — it comes back here and the caller shows it in
 * the form-level line. That is the only way a wrong guess about a field name stays in the open
 * instead of becoming a form that refuses valid input for no stated reason.
 *
 * A `400` whose every message found its field needs no sentence as well: the fields say it. A `409`
 * always does, because it describes an operation (the duplicate), not a field.
 */
export function applyProductFieldErrors(
  setError: UseFormSetError<ProductForm>,
  error: unknown,
): ProductFormFailure {
  const appError = toAppError(error)
  const fieldErrors = appError.fieldErrors ?? {}
  const leftovers: string[] = []
  let hasFieldErrors = false

  for (const [serverKey, message] of Object.entries(fieldErrors)) {
    const path = formPathOf(serverKey)
    if (isKnownPath(path)) {
      setError(path as FieldPath<ProductForm>, { message, type: 'server' })
      hasFieldErrors = true
    } else {
      // `field: message` — the API's own name for the thing it complained about, so a manager can
      // repeat it to support. Not an internal service name; the field is part of the contract.
      leftovers.push(`${serverKey}: ${message}`)
    }
  }

  if (leftovers.length > 0) return { message: leftovers.join(' '), hasFieldErrors }
  if (hasFieldErrors && appError.status !== 409) return { message: null, hasFieldErrors }
  return { message: appError.message, hasFieldErrors }
}
