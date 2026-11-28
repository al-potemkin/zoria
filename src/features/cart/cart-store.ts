import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/**
 * The cart — the only Zustand store and the only client-side data in the app
 * (AGENTS.md §7). There is no cart-service: a line is identified by the **variant SKU**,
 * so the same perfume in two volumes is two lines, and the same SKU added twice merges.
 *
 * A line keeps `sku`, `productId`, `quantity` and the display values known when it was
 * added. **Display values are never authoritative** — prices and availability are
 * re-read from the backend (`queries.ts`) and never written back here, so server data is
 * not mirrored into this store.
 *
 * Rules: quantity is an integer 1–1000, at most 50 lines. A line is never removed on its
 * own: an unavailable product stays until the user removes it.
 */

export const MIN_QUANTITY = 1
export const MAX_QUANTITY = 1000
export const MAX_LINES = 50

/** `persist` key. Kept exported so a test or a support note can point at the exact name. */
export const CART_STORAGE_KEY = 'zoria.cart'

export type CartLine = {
  sku: string
  productId: string
  quantity: number
  /** Snapshot for display only — the backend is re-read before anything is totalled. */
  name: string
  brand: string
  volumeMl: number | null
  price: number
  image: string | null
}

/** What a caller (the product page, F4) knows when it presses «В корзину». */
export type NewCartLine = Omit<CartLine, 'quantity'> & { quantity?: number }

export type AddLineResult = 'added' | 'merged' | 'line-limit-reached'

export type CartState = {
  lines: CartLine[]
  add: (line: NewCartLine) => AddLineResult
  setQuantity: (sku: string, quantity: number) => void
  remove: (sku: string) => void
  clear: () => void
}

/** Quantity is always a positive integer inside the limit — whatever the caller passes. */
export function clampQuantity(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(parsed)) return MIN_QUANTITY
  return Math.min(MAX_QUANTITY, Math.max(MIN_QUANTITY, Math.floor(parsed)))
}

/**
 * A line survives only with both identifiers: `sku` is its identity, `productId` is what
 * the refresh call needs. Anything else in a persisted blob is dropped, and duplicate
 * SKUs or an oversized cart are repaired rather than trusted.
 */
function sanitizeLine(value: unknown): CartLine | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  if (typeof raw.sku !== 'string' || raw.sku === '') return null
  if (typeof raw.productId !== 'string' || raw.productId === '') return null

  const price = typeof raw.price === 'number' && Number.isFinite(raw.price) ? Math.max(0, raw.price) : 0
  const volume = typeof raw.volumeMl === 'number' && Number.isFinite(raw.volumeMl) ? raw.volumeMl : null

  return {
    sku: raw.sku,
    productId: raw.productId,
    quantity: clampQuantity(raw.quantity),
    name: typeof raw.name === 'string' ? raw.name : '',
    brand: typeof raw.brand === 'string' ? raw.brand : '',
    volumeMl: volume,
    price,
    image: typeof raw.image === 'string' ? raw.image : null,
  }
}

/** Rehydration defence: localStorage is user-editable, so the persisted cart is validated. */
export function sanitizeLines(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return []

  const seen = new Set<string>()
  const lines: CartLine[] = []
  for (const candidate of value) {
    const line = sanitizeLine(candidate)
    if (!line || seen.has(line.sku)) continue
    seen.add(line.sku)
    lines.push(line)
    if (lines.length >= MAX_LINES) break
  }

  return lines
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      lines: [],

      add: (line) => {
        const { sku, quantity } = line
        const existing = get().lines.find((candidate) => candidate.sku === sku)

        if (existing) {
          // Same SKU → the quantity of that one line grows, capped at MAX_QUANTITY.
          set({
            lines: get().lines.map((candidate) =>
              candidate.sku === sku
                ? { ...candidate, quantity: clampQuantity(candidate.quantity + (quantity ?? MIN_QUANTITY)) }
                : candidate,
            ),
          })
          return 'merged'
        }

        if (get().lines.length >= MAX_LINES) return 'line-limit-reached'

        set({
          lines: [
            ...get().lines,
            {
              sku: line.sku,
              productId: line.productId,
              quantity: clampQuantity(line.quantity ?? MIN_QUANTITY),
              name: line.name,
              brand: line.brand,
              volumeMl: line.volumeMl,
              price: line.price,
              image: line.image,
            },
          ],
        })
        return 'added'
      },

      setQuantity: (sku, quantity) => {
        if (!get().lines.some((line) => line.sku === sku)) return
        set({
          lines: get().lines.map((line) =>
            line.sku === sku ? { ...line, quantity: clampQuantity(quantity) } : line,
          ),
        })
      },

      remove: (sku) => set({ lines: get().lines.filter((line) => line.sku !== sku) }),

      clear: () => set({ lines: [] }),
    }),
    {
      name: CART_STORAGE_KEY,
      version: 1,
      // Only the cart itself is persisted: actions and any future server data are not.
      partialize: (state) => ({ lines: state.lines }),
      merge: (persisted, current) => ({
        ...current,
        lines: sanitizeLines((persisted as { lines?: unknown } | undefined)?.lines),
      }),
    },
  ),
)

/** Header badge: how many items the user intends to order (sum of quantities). */
export function selectCartCount(state: CartState): number {
  return state.lines.reduce((sum, line) => sum + line.quantity, 0)
}
