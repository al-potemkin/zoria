import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { apiRequest, buildUrl, setTokenSource, type TokenSource } from '@/lib/api'
import { AppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

type FakeResponse = { status: number; body?: unknown; text?: string }

function jsonResponse({ status, body, text }: FakeResponse): Response {
  return new Response(text ?? (body === undefined ? '' : JSON.stringify(body)), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** `new Response('', { status: 204 })` is illegal per the fetch spec, so the client's own surface is faked. */
function emptyResponse(status = 204): Response {
  return { status, text: async () => '' } as Response
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  setTokenSource(null)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('buildUrl', () => {
  it('keeps requests same-origin when VITE_API_BASE_URL is empty (dev proxy)', () => {
    expect(buildUrl('/api/products')).toBe('/api/products')
  })

  it('sends arrays repeated, and skips empty values', () => {
    const url = buildUrl('/api/products', {
      brand: ['A', 'B'],
      gender: 'MEN',
      priceMin: 100,
      inStock: true,
      page: 0,
      missing: undefined,
      cleared: null,
    })

    expect(url).toBe('/api/products?brand=A&brand=B&gender=MEN&priceMin=100&inStock=true&page=0')
  })

  it('uses the gateway origin when it is configured', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'https://gateway.example.com/')

    expect(buildUrl('/api/products/filters')).toBe('https://gateway.example.com/api/products/filters')
  })

  it('refuses anything that is not a gateway API path', () => {
    expect(() => buildUrl('/internal/orders')).toThrow(/refusing to call/i)
    expect(() => buildUrl('http://inventory-host:8080/api/stock')).toThrow(/refusing to call/i)
  })
})

describe('apiRequest', () => {
  it('parses a JSON success body', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 200, body: { content: [], page: 0 } }))

    await expect(apiRequest<{ content: unknown[] }>('/api/products')).resolves.toEqual({
      content: [],
      page: 0,
    })
  })

  it('returns undefined for an empty body', async () => {
    fetchMock.mockResolvedValue(emptyResponse())

    await expect(apiRequest<void>('/api/order/1/return')).resolves.toBeUndefined()
  })

  it('sends a JSON body with its content type', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 201, body: { id: 'o-1' } }))

    await apiRequest('/api/order', {
      method: 'POST',
      body: { items: [{ sku: 'X-30', quantity: 1 }] },
      headers: { 'Idempotency-Key': 'k-1' },
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('/api/order')
    expect(init.method).toBe('POST')
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/json',
      'Idempotency-Key': 'k-1',
    })
    expect(init.body).toBe('{"items":[{"sku":"X-30","quantity":1}]}')
  })

  it('stays anonymous when no token source is wired (public catalogue)', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 200, body: {} }))

    await apiRequest('/api/products')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Authorization')
  })

  it('attaches the bearer token when the user is signed in', async () => {
    setTokenSource({ get: vi.fn().mockResolvedValue('t-1'), refresh: vi.fn() })
    fetchMock.mockResolvedValue(jsonResponse({ status: 200, body: {} }))

    await apiRequest('/api/order')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).toMatchObject({ Authorization: 'Bearer t-1' })
  })

  it('does not attach a token for an anonymous visitor', async () => {
    setTokenSource({ get: vi.fn().mockResolvedValue(null), refresh: vi.fn() })
    fetchMock.mockResolvedValue(jsonResponse({ status: 200, body: {} }))

    await apiRequest('/api/products')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Authorization')
  })

  it('refreshes once and retries once after a 401', async () => {
    const refresh = vi.fn().mockResolvedValue('t-2')
    setTokenSource({ get: vi.fn().mockResolvedValue('expired'), refresh })
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ status: 401, body: { detail: 'expired' } }))
      .mockResolvedValueOnce(jsonResponse({ status: 200, body: { id: 'o-1' } }))

    await expect(apiRequest<{ id: string }>('/api/order/1')).resolves.toEqual({ id: 'o-1' })

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [, retry] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(retry.headers).toMatchObject({ Authorization: 'Bearer t-2' })
  })

  it('surfaces the 401 when the retry still fails, without refreshing twice', async () => {
    const refresh = vi.fn().mockResolvedValue('t-2')
    setTokenSource({ get: vi.fn().mockResolvedValue('expired'), refresh })
    fetchMock.mockImplementation(async () => jsonResponse({ status: 401, body: { detail: 'expired' } }))

    await expect(apiRequest('/api/order')).rejects.toMatchObject({ status: 401 })
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not refresh when the failed request carried no token', async () => {
    const refresh = vi.fn().mockResolvedValue('t-2')
    setTokenSource({ get: vi.fn().mockResolvedValue(null), refresh })
    fetchMock.mockResolvedValue(jsonResponse({ status: 401, body: {} }))

    await expect(apiRequest('/api/products')).rejects.toMatchObject({ status: 401 })
    expect(refresh).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('throws an AppError with field messages on 400', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 400,
        body: { status: 400, errors: [{ field: 'delivery.city', message: 'Город обязателен' }] },
      }),
    )

    const error = await apiRequest('/api/order', { method: 'POST', body: {} }).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).fieldErrors).toEqual({ 'delivery.city': 'Город обязателен' })
  })

  it('chooses the stock text for a 409 marked as a stock conflict', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 409, body: { detail: 'stock' } }))

    const error = await apiRequest('/api/order', { method: 'POST', body: {}, conflict: 'stock' }).catch((e: unknown) => e)
    expect((error as AppError).message).toBe(strings.errors.conflict.stock)
  })

  it('normalizes a non-JSON failure body', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 502, text: '<html>Bad Gateway</html>' }))

    const error = await apiRequest('/api/products').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).message).toBe(strings.errors.status[500])
  })

  it('turns a network failure into status 0', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await apiRequest('/api/products').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).status).toBe(0)
    expect((error as AppError).message).toBe(strings.errors.network)
  })

  it('rethrows aborts so TanStack Query can handle cancellation', async () => {
    const abort = new DOMException('The user aborted a request.', 'AbortError')
    fetchMock.mockRejectedValue(abort)

    await expect(apiRequest('/api/products')).rejects.toBe(abort)
  })
})

describe('setTokenSource', () => {
  it('stops sending a token after the source is removed (sign out)', async () => {
    const source: TokenSource = { get: vi.fn().mockResolvedValue('t-1'), refresh: vi.fn() }
    setTokenSource(source)
    setTokenSource(null)
    fetchMock.mockResolvedValue(jsonResponse({ status: 200, body: {} }))

    await apiRequest('/api/order')

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(init.headers).not.toHaveProperty('Authorization')
  })
})
