import { useEffect, useRef } from 'react'
import type { RefObject } from 'react'

/**
 * Asks for one more page when a marker inside a scrollable region comes near the bottom of it
 * (`OrderHistory`, owner request, 2026-12-04: «реализуй бесконечную прокрутку, чтобы при
 * доскролливании до конца подгружалась следующая страница»).
 *
 * `IntersectionObserver` and not a scroll listener: a scroll listener runs on every frame of a
 * flick and reads `scrollHeight` from it, which is a layout the browser did not need; the observer
 * is told the geometry once and reports only the moment the answer changes. `rootMargin` widens the
 * band that counts as "at the end" so the next page usually arrives before the customer has run out
 * of rows to read.
 *
 * `enabled` is the caller's veto — no more pages, a page already in flight, a failed page — and
 * turning it off also unobserves, so a failure cannot be retried by a stray intersection. Where the
 * API does not exist (an older browser, a test environment) nothing is observed and nothing is
 * loaded: the rows already on screen stay, which is the same thing that happens when a customer
 * stops scrolling.
 */
export function useInfiniteScroll({
  rootRef,
  targetRef,
  onLoadMore,
  enabled,
}: {
  /** The scrollable region; left out, it is the viewport. */
  rootRef?: RefObject<HTMLElement | null>
  /** The marker at the end of what has been read. */
  targetRef: RefObject<HTMLElement | null>
  onLoadMore: () => void
  enabled: boolean
}) {
  // The callback is read when the intersection happens, not when the observer was built, so a
  // parent re-render cannot leave the observer holding a stale closure over a query state.
  const latest = useRef(onLoadMore)
  useEffect(() => {
    latest.current = onLoadMore
  }, [onLoadMore])

  useEffect(() => {
    const target = targetRef.current
    if (!enabled || !target || typeof IntersectionObserver === 'undefined') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) latest.current()
      },
      { root: rootRef?.current ?? null, rootMargin: '240px' },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [enabled, rootRef, targetRef])
}
