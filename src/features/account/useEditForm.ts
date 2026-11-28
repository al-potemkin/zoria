import { useCallback, useEffect, useState } from 'react'

/**
 * View ↔ edit for one card of the cabinet. The draft is taken from the saved values at the
 * moment editing opens, so a cancelled edit cannot leave a half-typed line behind and a
 * refetch cannot rewrite what the customer is typing. Both cards use this; only the fields and
 * the request differ.
 *
 * A card is a form of a handful of optional strings — React state is enough here. React Hook
 * Form and Zod are not installed in this project yet; they get their decision with F7, where
 * the checkout form has real rules to share (see `docs/progress.md`).
 */
export function useEditForm<K extends string>(saved: Record<K, string>) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Record<K, string>>(saved)

  const open = useCallback((): void => {
    setDraft(saved)
    setEditing(true)
  }, [saved])

  const close = useCallback((): void => setEditing(false), [])

  const set = useCallback(<Key extends K>(key: Key, value: string): void => {
    setDraft((previous) => ({ ...previous, [key]: value }))
  }, [])

  return { editing, draft, set, open, close }
}

/** How long the «Изменения сохранены» line stays: long enough to be read, short enough to go. */
const savedVisibleMs = 4_000

/**
 * The one-shot confirmation of a save. It is announced through a live region, and it disappears
 * by itself — a card that keeps saying «saved» under every visit would teach the customer to
 * ignore it.
 */
export function useSavedFlash(): { shown: boolean; start: () => void } {
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!shown) return
    const timer = setTimeout(() => setShown(false), savedVisibleMs)
    return () => clearTimeout(timer)
  }, [shown])

  return { shown, start: useCallback(() => setShown(true), []) }
}
