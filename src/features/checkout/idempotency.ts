import { useRef } from 'react'

/**
 * `Idempotency-Key` per checkout attempt (docs/backend/api-contracts.md).
 *
 * While the payload is byte-for-byte the same, the same UUID goes out again — that is what
 * makes retrying after a lost response repeat the original request instead of creating a
 * second order. The moment the payload changes (a line edited, a field retyped) the attempt
 * is a new one and gets a new key. The key is deliberately not stored anywhere: leaving
 * checkout and coming back starts a fresh attempt.
 */
export function useIdempotencyKey(): (signature: string) => string {
  const last = useRef<{ signature: string; key: string } | null>(null)

  return function keyFor(signature: string): string {
    if (last.current?.signature === signature) return last.current.key

    const key = crypto.randomUUID()
    last.current = { signature, key }
    return key
  }
}
