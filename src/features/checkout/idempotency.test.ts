import { renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useIdempotencyKey } from '@/features/checkout/idempotency'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('useIdempotencyKey', () => {
  it('gives one UUID per attempt and repeats it while the payload is identical', () => {
    const { result } = renderHook(() => useIdempotencyKey())

    const first = result.current('payload-a')

    expect(first).toMatch(uuid)
    // The retry after a lost response is the whole point of the header.
    expect(result.current('payload-a')).toBe(first)
  })

  it('starts a new attempt as soon as the payload changes', () => {
    const { result } = renderHook(() => useIdempotencyKey())

    const first = result.current('payload-a')
    const second = result.current('payload-a-1')

    expect(second).toMatch(uuid)
    expect(second).not.toBe(first)
    // The changed payload is now the attempt: going back to the old text is a new key too.
    expect(result.current('payload-a')).not.toBe(first)
  })
})
