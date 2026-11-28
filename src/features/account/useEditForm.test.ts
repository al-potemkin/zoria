import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useEditForm, useSavedFlash } from '@/features/account/useEditForm'

type Draft = { city: string }

const kyiv: Draft = { city: 'Київ' }

/**
 * The two cards of the cabinet share this state, so the two behaviours that would be a bug in
 * both are tested once, here: an edit starts from the saved values, and a new read from the
 * server never rewrites what the customer is typing.
 */
describe('useEditForm', () => {
  it('starts in the reading state with the saved values', () => {
    const { result } = renderHook(() => useEditForm(kyiv))

    expect(result.current.editing).toBe(false)
    expect(result.current.draft).toEqual(kyiv)
  })

  it('takes the saved values into the draft when editing opens', () => {
    const { result } = renderHook(() => useEditForm(kyiv))

    act(() => result.current.open())
    expect(result.current.editing).toBe(true)

    act(() => result.current.set('city', 'Лв'))
    expect(result.current.draft.city).toBe('Лв')

    // A second «Изменить» starts from the server again, not from the abandoned draft.
    act(() => result.current.close())
    act(() => result.current.open())
    expect(result.current.draft).toEqual(kyiv)
  })

  it('seeds the draft from the latest read and lets a refetch pass by untouched', () => {
    const { result, rerender } = renderHook(({ saved }) => useEditForm(saved), {
      initialProps: { saved: kyiv },
    })

    // A refetch lands while the card is being read: the next edit opens with the new value.
    rerender({ saved: { city: 'Львів' } })
    act(() => result.current.open())
    expect(result.current.draft.city).toBe('Львів')

    // A refetch lands behind a half-typed line: the typed value wins, the server cannot
    // overwrite what the customer is writing.
    act(() => result.current.set('city', 'Харків'))
    rerender({ saved: { city: 'Одеса' } })
    expect(result.current.draft.city).toBe('Харків')
  })
})

describe('useSavedFlash', () => {
  it('is quiet until a save lands, and goes quiet again on its own', () => {
    vi.useFakeTimers()
    try {
      const { result } = renderHook(() => useSavedFlash())
      expect(result.current.shown).toBe(false)

      act(() => result.current.start())
      expect(result.current.shown).toBe(true)

      act(() => {
        vi.advanceTimersByTime(4_000)
      })
      expect(result.current.shown).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })
})
