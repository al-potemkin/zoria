import { act, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { describe, expect, it } from 'vitest'
import { fadeMs, useFadePresence } from '@/components/ui/useFadePresence'

/**
 * A fade belongs to CSS; this hook only owns the question of when a node may leave the page.
 * That is not nothing: the browser cannot draw the last frames of a pop-up whose node has
 * already been taken out, and a pop-up that does something with its own box on opening — the
 * size list of a card handing the focus to the selected row — cannot find a box that arrives a
 * commit late. What a real browser does with `.fade-pop` is proven in `e2e/catalogue.spec.ts`;
 * these are the two promises the CSS cannot make on its own.
 */
describe('useFadePresence', () => {
  const box = () => screen.queryByText('the box')

  function PopUp({ open }: { open: boolean }) {
    return useFadePresence(open) ? <p data-box>the box</p> : null
  }

  /** A real wait, wrapped: the hook's own timer lands outside the test's act(). */
  const nap = (ms: number) =>
    act(async () => {
      await new Promise<void>((resolve) => window.setTimeout(resolve, ms))
    })

  it('is in the page from the first render it is open in', () => {
    render(<PopUp open />)

    expect(box()).toBeInTheDocument()
  })

  it('puts the node in the page in the very commit that opened it', () => {
    // The reason the hook answers during render rather than from an effect. An effect-based
    // version inserts the node one commit later, so an effect of the opening commit reads a
    // page the node is not in yet — and a pop-up that focuses or measures its own box on
    // opening quietly does nothing instead.
    let thereWhenAsked: boolean | null = null

    function Probe({ open }: { open: boolean }) {
      const mounted = useFadePresence(open)
      useEffect(() => {
        if (open) thereWhenAsked = Boolean(document.querySelector('[data-box]'))
      }, [open])
      return mounted ? <p data-box>the box</p> : null
    }

    const { rerender } = render(<Probe open={false} />)
    expect(box()).toBeNull()
    expect(thereWhenAsked).toBeNull()

    rerender(<Probe open />)

    expect(box()).toBeInTheDocument()
    expect(thereWhenAsked).toBe(true)
  })

  it('keeps a closing pop-up in the page for its fade and lets it go afterwards', async () => {
    const { rerender } = render(<PopUp open />)
    rerender(<PopUp open={false} />)

    // Half way through the fade the node still exists — those are the frames being drawn.
    await nap(fadeMs / 2)
    expect(box()).toBeInTheDocument()

    await waitFor(() => expect(box()).toBeNull())
  })

  it('lets a pop-up reopened during its fade stay open', async () => {
    const { rerender } = render(<PopUp open />)
    rerender(<PopUp open={false} />)
    await nap(fadeMs / 2)

    rerender(<PopUp open />)
    await nap(fadeMs * 2)

    // A timer left over from the abandoned fade would have closed it from behind.
    expect(box()).toBeInTheDocument()
  })

  it('mounts nothing at all while the pop-up was never asked for', () => {
    render(<PopUp open={false} />)

    expect(box()).toBeNull()
  })
})
