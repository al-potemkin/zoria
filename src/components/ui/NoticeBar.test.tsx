import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeBar } from '@/components/ui/NoticeBar'

/**
 * The bar owns its whole life cycle: it arrives from below the viewport edge, rests, leaves
 * down, and only then lets its owner remove it. Timers are faked — waiting four real seconds
 * in a test suite is a tax nobody should pay.
 */
describe('NoticeBar', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  const bar = () => screen.getByRole('status')

  /** One animation frame: the browser needs it to have a starting value to move from. */
  const frame = () => act(() => vi.advanceTimersByTime(16))

  it('slides up from below the edge, rests, slides back down and reports it is gone', () => {
    const onDone = vi.fn()
    render(<NoticeBar text="Вход сейчас недоступен. Попробуйте ещё раз позже." onDone={onDone} />)

    expect(bar()).toHaveTextContent('Вход сейчас недоступен')
    // Mounted below the edge, so the frame that follows reads as a move upwards.
    expect(bar().className).toContain('translate-y-full')

    frame()
    expect(bar().className).toContain('translate-y-0')
    expect(onDone).not.toHaveBeenCalled()

    act(() => vi.advanceTimersByTime(3_999))
    expect(bar().className).toContain('translate-y-0')

    act(() => vi.advanceTimersByTime(1))
    expect(bar().className).toContain('translate-y-full')
    expect(onDone).not.toHaveBeenCalled()

    // The node leaves only after the slide-down has finished, otherwise it would be cut off.
    act(() => vi.advanceTimersByTime(260))
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('never outlives the component that showed it', () => {
    const onDone = vi.fn()
    const view = render(<NoticeBar text="Ошибка" onDone={onDone} />)
    frame()

    view.unmount()
    act(() => vi.advanceTimersByTime(5_000))

    expect(onDone).not.toHaveBeenCalled()
  })
})
