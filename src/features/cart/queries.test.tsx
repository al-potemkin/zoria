import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CartLine } from '@/features/cart/cart-store'
import { useCartStore } from '@/features/cart/cart-store'
import { useCartLines } from '@/features/cart/queries'
import { productDetailOptions } from '@/features/product-details/queries'
import type { ProductDetailDto } from '@/features/product-details/api'
import { apiRequest } from '@/lib/api'
import { AppError } from '@/lib/errors'

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>()
  return { ...actual, apiRequest: vi.fn() }
})

const api = vi.mocked(apiRequest)

const variant50 = { sku: 'sku-50', volumeMl: 50, price: 3400, active: true, inStock: true }

const product = (id: string, overrides: ProductDetailDto = {}): ProductDetailDto => ({
  id,
  name: `Арома ${id}`,
  brand: 'Maison Zoria',
  mainImage: `https://cdn.example/${id}.jpg`,
  // One product, two volumes: the cart can hold both as two separate lines.
  variants: [
    variant50,
    { sku: 'sku-100', volumeMl: 100, price: 5400, active: true, inStock: true },
    { sku: 'sku-2', volumeMl: 30, price: 2100, active: true, inStock: true },
  ],
  ...overrides,
})

const stored = (overrides: Partial<CartLine> = {}): CartLine => ({
  sku: 'sku-50',
  productId: 'p-1',
  quantity: 1,
  name: 'Старое имя',
  brand: 'Maison Zoria',
  volumeMl: 50,
  price: 3200,
  image: null,
  ...overrides,
})

const wrapper = ({ children }: { children: ReactNode }) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

const pathsCalled = () => api.mock.calls.map(([path]) => path)

beforeEach(() => {
  api.mockReset()
  useCartStore.setState({ lines: [] })
})

describe('useCartLines', () => {
  it('asks once per distinct product, never per SKU or per line', async () => {
    useCartStore.setState({
      lines: [stored(), stored({ sku: 'sku-100', volumeMl: 100 }), stored({ productId: 'p-2', sku: 'sku-2' })],
    })
    api.mockImplementation((path) => Promise.resolve(product(String(path).split('/').pop() ?? '')))

    const { result } = renderHook(() => useCartLines(), { wrapper })

    await waitFor(() => expect(result.current.isRefreshing).toBe(false))

    expect(pathsCalled()).toEqual(['/api/products/p-1', '/api/products/p-2'])
    expect(result.current.views.map((view) => view.refreshState)).toEqual(['ok', 'ok', 'ok'])
  })

  it('opens on a fresh price instead of the one stored in localStorage', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product('p-1'))

    const { result } = renderHook(() => useCartLines(), { wrapper })
    await waitFor(() => expect(result.current.views[0]?.refreshState).toBe('ok'))

    expect(result.current.views[0]).toMatchObject({ price: 3400, priceChanged: true, name: 'Арома p-1' })
    expect(result.current.summary).toMatchObject({ total: 3400, pendingLines: 0, unavailableLines: 0 })
    // The store keeps the snapshot: server data is not mirrored into it.
    expect(useCartStore.getState().lines[0]?.price).toBe(3200)
  })

  it('keeps a line whose product is gone and marks it', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockRejectedValue(new AppError({ status: 404, message: 'Запрошенное не найдено.' }))

    const { result } = renderHook(() => useCartLines(), { wrapper })
    await waitFor(() => expect(result.current.views[0]?.refreshState).toBe('unavailable'))

    expect(result.current.views[0]?.unavailableReason).toBe('not-found')
    expect(result.current.summary).toMatchObject({ total: 0, unavailableLines: 1 })
    // The line itself is untouched — only the user removes it.
    expect(useCartStore.getState().lines).toHaveLength(1)
  })

  it('marks a line it could not check as unknown rather than gone', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockRejectedValue(new AppError({ status: 502, message: 'Сервер временно недоступен.' }))

    const { result } = renderHook(() => useCartLines(), { wrapper })
    await waitFor(() => expect(result.current.views[0]?.refreshState).toBe('unavailable'))

    expect(result.current.views[0]?.unavailableReason).toBe('error')
  })

  it('re-reads the products when asked to, which is what checkout must do first', async () => {
    useCartStore.setState({ lines: [stored()] })
    api.mockResolvedValue(product('p-1'))

    const { result } = renderHook(() => useCartLines(), { wrapper })
    await waitFor(() => expect(result.current.views[0]?.refreshState).toBe('ok'))

    // Not awaited: the state update it causes must land inside RTL's async wrapper.
    void result.current.refresh()

    await waitFor(() => expect(pathsCalled()).toHaveLength(2))
  })

  it('has nothing to refresh for an empty cart', async () => {
    const { result } = renderHook(() => useCartLines(), { wrapper })

    await waitFor(() => expect(result.current.views).toEqual([]))
    expect(api).not.toHaveBeenCalled()
    expect(result.current.summary.total).toBe(0)
  })

  it('keys the query by product so the cache is not shared across products', () => {
    expect(productDetailOptions('p-1').queryKey).toEqual(['products', 'detail', 'p-1'])
  })
})
