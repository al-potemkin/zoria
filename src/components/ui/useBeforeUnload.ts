import { useEffect } from 'react'

/**
 * While an order request is in flight the user cannot see whether it reached the gateway, so
 * leaving the page (or closing the tab) risks a second attempt later. The browser's own
 * standard prompt is what warns them — the app deliberately writes no text of its own here.
 */
export function useBeforeUnload(active: boolean): void {
  useEffect(() => {
    if (!active) return

    function guard(event: BeforeUnloadEvent) {
      event.preventDefault()
    }

    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [active])
}
