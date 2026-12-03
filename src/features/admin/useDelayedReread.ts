import { useCallback, useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import type { QueryKey } from '@tanstack/react-query'

/** "A few seconds" in the requirements, as a number one can read in a test. */
export const REREAD_DELAY_MS = 4_000

/**
 * One automatic re-read a few seconds after a successful write (requirements, "Data
 * synchronization").
 *
 * The services exchange events through Kafka, so a quantity here and the `inStock` flag in the
 * catalogue can disagree for a moment after the request already answered `200`. That is not an
 * error and the UI does not pretend otherwise: it reads the table once more after a pause. What
 * it deliberately is not: polling, a spinner, or a second read hidden inside the mutation — a
 * person who does not trust the pause has the «Обновить» button.
 *
 * The timer belongs to the component that scheduled it: leaving the panel cancels it, so a
 * navigation cannot come back as a request for a screen nobody is looking at.
 */
export function useDelayedReread(queryKey: QueryKey, delayMs: number = REREAD_DELAY_MS) {
  const client = useQueryClient()
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  return useCallback((): void => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      void client.invalidateQueries({ queryKey })
    }, delayMs)
  }, [client, queryKey, delayMs])
}
