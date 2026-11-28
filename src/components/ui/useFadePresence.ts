import { useEffect, useState } from 'react'

/**
 * How long a pop-up takes to fade — `--default-transition-duration` in `src/index.css`, which
 * is what the class `.fade-pop` there transitions with.
 *
 * Both ends have to agree. CSS decides how long a frame of the fade takes; this decides how
 * long the node has to stay in the page to be drawn. Too short and the last frames are cut
 * off, too long and an empty node outlives its animation.
 */
export const fadeMs = 200

/**
 * Keeps a pop-up in the DOM long enough to be faded out (owner request: the size list of a
 * card and the panel under it must not jump in and out).
 *
 * `open` is the truth about whether the customer asked for this pop-up. It cannot also be the
 * answer to “is it in the page”, because React removing a node is not an animation: the
 * browser is never given a frame in which the thing is still there and already on its way
 * out. So a closed pop-up is kept for one more `fadeMs` and unmounted when the fade has had
 * its time — and everything that must be true the instant the pop-up is dismissed (its
 * `aria-hidden`, its `pointer-events-none`, the trigger's `aria-expanded`) is driven by
 * `open`, not by this.
 *
 * The way in needs no keeping: the node is inserted with the `.fade-pop` classes already
 * carrying the open state, and `@starting-style` gives the browser the transparent frame to
 * start from.
 */
export function useFadePresence(open: boolean): boolean {
  const [mounted, setMounted] = useState(open)

  // Adjusted during render rather than from an effect, deliberately: opening has to put the
  // node in the page in this very commit. An effect would insert it one commit later, and
  // whatever a pop-up does with its own node on opening — the size list putting the focus on
  // the selected row — would run against a node that is not there yet.
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    if (open) return
    const timer = window.setTimeout(() => setMounted(false), fadeMs)
    return () => window.clearTimeout(timer)
  }, [open])

  return mounted
}
