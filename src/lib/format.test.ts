import { describe, expect, it } from 'vitest'
import { formatDate, formatPrice } from '@/lib/format'

/** `uk-UA` groups with non-breaking spaces — normalise before comparing (requirements §3). */
function plain(value: string): string {
  return value.replace(/[\u00a0\u2009\u202f]/g, ' ')
}

describe('formatPrice', () => {
  it('formats a whole amount without trailing ",00"', () => {
    expect(plain(formatPrice(2500))).toBe('2 500 ₴')
    expect(plain(formatPrice(0))).toBe('0 ₴')
  })

  it('keeps up to two decimals and separates them with a dot', () => {
    // The owner's rule: kopecks come after a dot, not after the `uk-UA` comma. The grouping
    // space and the ₴ sign still belong to `uk-UA` — only the decimal separator is rewritten.
    expect(plain(formatPrice(2499.75))).toBe('2 499.75 ₴')
    expect(plain(formatPrice(1299.5))).toBe('1 299.5 ₴')
    expect(plain(formatPrice(0.99))).toBe('0.99 ₴')
  })

  it('never invents decimals a whole amount does not have', () => {
    expect(plain(formatPrice(2500))).not.toContain('.')
  })

  it('groups thousands with a non-breaking space', () => {
    expect(formatPrice(100000)).toContain('\u00a0')
  })

  it('is one formatter instance, so all prices render identically', () => {
    expect(formatPrice(1000)).toBe(formatPrice(1000))
    expect(plain(formatPrice(1000))).toBe('1 000 ₴')
  })
})

describe('formatDate', () => {
  it('formats a date in ru-RU', () => {
    // Built from local parts so the assertion does not depend on the machine timezone.
    expect(formatDate(new Date(2026, 11, 25))).toBe('25 декабря 2026 г.')
  })

  it('returns an empty string for empty or unparsable input', () => {
    expect(formatDate('')).toBe('')
    expect(formatDate(null)).toBe('')
    expect(formatDate(undefined)).toBe('')
    expect(formatDate('not a date')).toBe('')
  })
})
