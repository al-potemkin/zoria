import { describe, expect, it } from 'vitest'
import type { OrderDto, OrderSummaryDto } from '@/features/admin/orders/api'
import { orderNumber, toCardView, toTableView } from '@/features/admin/orders/mappers'

const summary = (over: OrderSummaryDto = {}): OrderSummaryDto => ({
  id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
  userId: 'u-1',
  status: 'AWAITING_PAYMENT',
  totalAmount: 3200,
  expiresAt: '2026-12-02T12:00:00Z',
  createdAt: '2026-12-02T10:00:00Z',
  ...over,
})

const order = (over: OrderDto = {}): OrderDto => ({
  ...summary(),
  delivery: {
    recipientName: 'Ирина Коваль',
    recipientPhone: '+380501234567',
    city: 'Львів',
    address: 'вул. Січових Стрільців, 8',
  },
  items: [
    {
      sku: 'ZOR-IRIS-50',
      productId: 'p-1',
      productName: 'Ночной ирис',
      volumeMl: 50,
      unitPrice: 3200,
      quantity: 1,
      lineTotal: 3200,
    },
  ],
  ...over,
})

describe('orderNumber', () => {
  /**
   * The list prints a short id (requirements). Eight leading characters is this project's answer to
   * "short": enough to tell two orders of one screen apart, too little to be worth copying — so the
   * card prints the whole thing.
   */
  it('prints the leading characters of the id', () => {
    expect(orderNumber('3fa85f64-5717-4562-b3fc-2c963f66afa6')).toBe('3fa85f64')
  })
})

describe('toTableView', () => {
  it('is an empty list when the gateway sent no wrapper at all', () => {
    expect(toTableView(undefined).rows).toEqual([])
  })

  it('shows the payment deadline only while the order still waits for payment', () => {
    const waiting = toTableView({ content: [summary()] }).rows[0]
    const paid = toTableView({ content: [summary({ status: 'PAID' })] }).rows[0]

    expect(waiting.expiresAt).toBe('2026-12-02T12:00:00Z')
    // A deadline of an order that is already paid is not a thing a manager should be shown: the
    // requirements print it for «Ожидает оплаты», and nowhere else.
    expect(paid.expiresAt).toBeNull()
  })

  /**
   * A status the frontend has never met is kept exactly as it came. The mapper is where a "clean"
   * implementation would be tempted to normalise or drop it; doing that would hide the one signal
   * that the backend moved ahead of this app.
   */
  it('keeps a status it does not know', () => {
    const row = toTableView({ content: [summary({ status: 'IN_TRANSIT' as OrderSummaryDto['status'] })] })
      .rows[0]

    expect(row.status).toBe('IN_TRANSIT')
  })

  it('carries the page counts of the wrapper through, as numbers or as nulls', () => {
    const view = toTableView({ content: [summary()], page: 1, size: 50, totalElements: 120, totalPages: 3 })

    expect(view).toMatchObject({ page: 1, size: 50, totalElements: 120, totalPages: 3 })
    expect(toTableView({}).totalPages).toBeNull()
  })
})

describe('toCardView', () => {
  it('is nothing when there is no order', () => {
    expect(toCardView(undefined)).toBeNull()
  })

  it('maps the snapshot the order carries: delivery, lines, buyer', () => {
    const card = toCardView(order())

    // `productName` in the contract is `name` in the view model — the only rename in this file, and
    // the reason the DTO is not handed to a component.
    expect(card).toMatchObject({
      buyerId: 'u-1',
      delivery: { recipientName: 'Ирина Коваль', city: 'Львів', address: 'вул. Січових Стрільців, 8' },
      lines: [{ sku: 'ZOR-IRIS-50', name: 'Ночной ирис', volumeMl: 50, quantity: 1, lineTotal: 3200 }],
    })
  })

  it('leaves an absent value absent instead of inventing one', () => {
    const card = toCardView({ id: 'o-1', status: 'PAID' })

    expect(card?.delivery).toBeNull()
    expect(card?.lines).toEqual([])
    expect(card?.totalAmount).toBeNull()
    expect(card?.buyerId).toBeNull()
  })

  it('treats an empty string as not said', () => {
    const card = toCardView(order({ delivery: { recipientName: '   ', city: 'Львів' } }))

    expect(card?.delivery?.recipientName).toBeNull()
    expect(card?.delivery?.city).toBe('Львів')
  })
})
