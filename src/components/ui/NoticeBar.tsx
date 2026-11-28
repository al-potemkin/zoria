import { useEffect, useState } from 'react'

/** How long a notice rests on screen before it starts to leave. */
const visibleMs = 4_000
/** Slightly longer than the leave transition, so the node goes away once it has slid out. */
const leaveMs = 260

type Phase = 'enter' | 'open' | 'leave'

type NoticeBarProps = {
  text: string
  /** Called after the leave animation; the owner is what removes the notice from the tree. */
  onDone: () => void
}

/**
 * A one-line message pinned to the bottom edge of the viewport (F6). It slides up from
 * below the edge when it appears, rests four seconds and slides back down — a transient
 * error should not sit on top of the shop forever, and moving vertically is where it came
 * from and where it goes. `motion-reduce` skips the travel; the message and its timing stay.
 */
export function NoticeBar({ text, onDone }: NoticeBarProps) {
  // `enter` renders the bar below the edge; the next frame moves it in, so the browser has
  // a starting value to transition from.
  const [phase, setPhase] = useState<Phase>('enter')

  useEffect(() => {
    const frame = requestAnimationFrame(() => setPhase('open'))
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    if (phase !== 'open') return
    const timer = window.setTimeout(() => setPhase('leave'), visibleMs)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (phase !== 'leave') return
    const timer = window.setTimeout(onDone, leaveMs)
    return () => window.clearTimeout(timer)
  }, [phase, onDone])

  return (
    <p
      role="status"
      className={`fixed inset-x-0 bottom-0 z-30 bg-ink px-5 py-3 text-center text-sm text-ivory transition-transform motion-reduce:transition-none ${
        phase === 'open' ? 'translate-y-0 ease-out duration-250' : 'translate-y-full ease-in duration-200'
      }`}
    >
      {text}
    </p>
  )
}
