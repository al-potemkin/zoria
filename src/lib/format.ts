/**
 * The single formatting module (requirements §3). Prices: `uk-UA` / UAH, no trailing ",00"
 * for whole amounts. Dates: `ru-RU`. Nothing else in the app formats money or dates.
 */

const priceFormatter = new Intl.NumberFormat('uk-UA', {
  style: 'currency',
  currency: 'UAH',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
})

/**
 * Money for display. Backend prices are authoritative; this never rounds a total.
 *
 * `uk-UA` supplies the thin space between thousands and the ₴ sign, but it writes kopecks
 * after a comma; the owner wants a dot. The separator is therefore taken from the
 * formatter's own parts and rewritten — a `replace(/,/g, '.')` on the finished string would
 * happily rewrite a comma that belongs to something else.
 */
export function formatPrice(value: number): string {
  return priceFormatter
    .formatToParts(value)
    .map((part) => (part.type === 'decimal' ? '.' : part.value))
    .join('')
}

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

/**
 * Date in Russian, e.g. «25 декабря 2026 г.».
 * Empty or unparsable input returns '' so callers can fall back to strings.common.notSpecified.
 */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''

  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return dateFormatter.format(date)
}

const dateTimeFormatter = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
})

/**
 * A moment, not only a day. The payment deadline of an order is a window of minutes, so the
 * date alone would ask the customer to pay «до 5 декабря» for a window that closed long ago.
 * Kept in this module for the same reason as everything else: one place formats dates.
 */
export function formatDateTime(value: string | number | Date | null | undefined): string {
  if (value === null || value === undefined || value === '') return ''

  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''

  return dateTimeFormatter.format(date)
}
