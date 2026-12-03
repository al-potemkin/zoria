import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REREAD_DELAY_MS, useDelayedReread } from '@/features/admin/useDelayedReread'

/** Any key will do: what is under test is the pause, not whose cache it invalidates. */
const key = ['admin', 'stock'] as const

/**
 * The pause the requirements ask for ("one automatic re-read a few seconds after an action;
 * there is no constant polling") is the whole behaviour of this hook, and all four cases of it
 * are cheap to prove here — under fake timers, which is the one thing a page cannot hold still.
 */
function setup() {
  const client = new QueryClient()
  const invalidate = vi.spyOn(client, 'invalidateQueries')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  return { hook: renderHook(() => useDelayedReread(key), { wrapper }), invalidate }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useDelayedReread', () => {
  it('reads nothing while the pause is still running', () => {
    const { hook, invalidate } = setup()

    act(() => hook.result.current())
    vi.advanceTimersByTime(REREAD_DELAY_MS - 1)

    expect(invalidate).not.toHaveBeenCalled()
  })

  it('reads the table once the pause is over', () => {
    const { hook, invalidate } = setup()

    act(() => hook.result.current())
    vi.advanceTimersByTime(REREAD_DELAY_MS)

    expect(invalidate).toHaveBeenCalledTimes(1)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: key })
  })

  /** Two writes in a row are one re-read, not two requests stacked on the same moment. */
  it('counts one pause for several actions', () => {
    const { hook, invalidate } = setup()

    act(() => {
      hook.result.current()
      hook.result.current()
    })
    vi.advanceTimersByTime(REREAD_DELAY_MS)

    expect(invalidate).toHaveBeenCalledTimes(1)
  })

  it('is forgotten when the panel leaves', () => {
    const { hook, invalidate } = setup()

    act(() => hook.result.current())
    hook.unmount()
    vi.advanceTimersByTime(REREAD_DELAY_MS * 2)

    expect(invalidate).not.toHaveBeenCalled()
  })
})
