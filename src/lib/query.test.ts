import { describe, expect, it } from 'vitest'
import { shouldRetry } from '@/lib/query'
import { AppError } from '@/lib/errors'

const appError = (status: number) => new AppError({ status, message: 'x' })

describe('shouldRetry', () => {
  it.each([400, 401, 403, 404, 409])('does not retry %i', (status) => {
    expect(shouldRetry(0, appError(status))).toBe(false)
  })

  it('retries a network failure and a 5xx once', () => {
    expect(shouldRetry(0, appError(0))).toBe(true)
    expect(shouldRetry(0, appError(500))).toBe(true)
    expect(shouldRetry(1, appError(500))).toBe(false)
  })

  it('retries an unknown throw once', () => {
    expect(shouldRetry(0, new TypeError('Failed to fetch'))).toBe(true)
    expect(shouldRetry(1, new TypeError('Failed to fetch'))).toBe(false)
  })
})
