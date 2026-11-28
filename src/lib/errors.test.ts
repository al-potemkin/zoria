import { describe, expect, it } from 'vitest'
import { AppError, messageForStatus, normalizeError, toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/** The body shape all services send (`ApiProblem`). */
const problem = {
  title: 'Bad Request',
  status: 400,
  detail: 'delivery.city: must not be blank (internal note id=512)',
  instance: '/api/order',
  code: 'VALIDATION_ERROR',
  timestamp: '2026-11-27T10:00:00Z',
  traceId: 'tr-8f2a',
  source: 'order-service',
  errors: [
    { field: 'delivery.city', message: 'Город обязателен' },
    { field: 'items[0].quantity', message: 'Количество должно быть больше нуля' },
  ],
}

describe('normalizeError', () => {
  it('maps 400 `errors[]` onto form fields and keeps the status text', () => {
    const error = normalizeError(400, problem)

    expect(error).toBeInstanceOf(AppError)
    expect(error.status).toBe(400)
    expect(error.message).toBe(strings.errors.status[400])
    expect(error.fieldErrors).toEqual({
      'delivery.city': 'Город обязателен',
      'items[0].quantity': 'Количество должно быть больше нуля',
    })
  })

  it('drops field entries that have no field or no message', () => {
    const error = normalizeError(400, { errors: [{ field: 'city' }, { message: 'oops' }, { field: 'phone', message: 'Нужен +380' }] })

    expect(error.fieldErrors).toEqual({ phone: 'Нужен +380' })
  })

  it.each([
    [401, strings.errors.status[401]],
    [403, strings.errors.status[403]],
    [404, strings.errors.status[404]],
    [409, strings.errors.status[409]],
    [500, strings.errors.status[500]],
  ])('chooses the Russian text for %i', (status, message) => {
    expect(normalizeError(status, problem).message).toBe(message)
  })

  it('chooses the 409 text by operation', () => {
    expect(normalizeError(409, problem, { conflict: 'stock' }).message).toBe(strings.errors.conflict.stock)
    expect(normalizeError(409, problem, { conflict: 'cancel' }).message).toBe(strings.errors.conflict.cancel)
    expect(normalizeError(409, problem, { conflict: 'return' }).message).toBe(strings.errors.conflict.return)
    expect(normalizeError(409, problem).message).toBe(strings.errors.status[409])
  })

  it('treats every 5xx as the service-unavailable text', () => {
    expect(normalizeError(502, problem).message).toBe(strings.errors.status[500])
    expect(normalizeError(503, problem).message).toBe(strings.errors.status[500])
  })

  it('never shows the raw title, detail or code', () => {
    for (const status of [400, 403, 404, 409, 500]) {
      const error = normalizeError(status, problem)
      expect(error.message).not.toContain(problem.detail)
      expect(error.message).not.toContain(problem.title)
      expect(error.message).not.toContain(problem.code)
    }
  })

  it('surfaces traceId as a support code, and nothing when it is absent or blank', () => {
    expect(normalizeError(500, problem).traceId).toBe('tr-8f2a')
    expect(normalizeError(500, { traceId: '' }).traceId).toBeUndefined()
    expect(normalizeError(500, {}).traceId).toBeUndefined()
  })

  it('handles a body that is not JSON (an HTML gateway page)', () => {
    const error = normalizeError(502, '<html><body>502 Bad Gateway</body></html>')

    expect(error.status).toBe(502)
    expect(error.message).toBe(strings.errors.status[500])
    expect(error.traceId).toBeUndefined()
    expect(error.fieldErrors).toEqual({})
  })

  it('handles an empty body and a body of the wrong shape', () => {
    expect(normalizeError(404, undefined).message).toBe(strings.errors.status[404])
    expect(normalizeError(404, []).fieldErrors).toEqual({})
    expect(normalizeError(404, 'not json').message).toBe(strings.errors.status[404])
  })

  it('falls back for statuses the specs do not document', () => {
    expect(normalizeError(418, problem).message).toBe(strings.errors.unexpected)
    expect(messageForStatus(422)).toBe(strings.errors.unexpected)
    expect(messageForStatus(599)).toBe(strings.errors.status[500])
  })
})

describe('toAppError', () => {
  it('turns a network failure into status 0 with the network text', () => {
    const error = toAppError(new TypeError('Failed to fetch'))

    expect(error.status).toBe(0)
    expect(error.message).toBe(strings.errors.network)
    expect(error).toBeInstanceOf(Error)
  })

  it('passes an AppError through untouched', () => {
    const original = normalizeError(404, problem)
    expect(toAppError(original)).toBe(original)
  })
})
