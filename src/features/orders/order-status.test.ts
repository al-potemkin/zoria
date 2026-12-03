import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  isAwaitingPayment,
  isOrderStatus,
  orderActions,
  orderStatusLabel,
  orderStatusValues,
} from '@/features/orders/order-status'

/**
 * The status module stands between the backend's enum and the customer's screen, so it is
 * tested against both sides of that deal: against the **committed OpenAPI snapshot** (the
 * values the gateway can actually send — AGENTS.md §6 forbids inventing a status, and this is
 * the rule made executable) and against the **owner's Russian wording** written out in this
 * file rather than read back from `strings.ts`, which would let the test agree with any edit
 * to the copy.
 */
const spec = JSON.parse(
  readFileSync('docs/backend/openapi/order-service.json', 'utf8'),
) as unknown as {
  components: { schemas: { OrderResponse: { properties: { status: { enum: string[] } } } } }
}

/** The owner's table in requirements §1, verbatim. */
const expectedLabels: Record<string, string> = {
  AWAITING_PAYMENT: 'Ожидает оплаты',
  PAID: 'Оплачен',
  SHIPPED: 'Отправлен',
  RETURN_REQUESTED: 'Возврат запрошен',
  RETURN_REJECTED: 'Возврат отклонён',
  RETURNED: 'Возвращён',
  CANCELLED: 'Отменён',
  EXPIRED: 'Срок оплаты истёк',
}

describe('order status values', () => {
  it('knows exactly the statuses the gateway can send', () => {
    expect(orderStatusValues).toEqual(spec.components.schemas.OrderResponse.properties.status.enum)
  })
})

describe('orderStatusLabel', () => {
  for (const value of orderStatusValues) {
    it(`says «${expectedLabels[value]}» for ${value}`, () => {
      expect(orderStatusLabel(value)).toBe(expectedLabels[value])
    })
  }

  it('shows an unknown status as it came, inside a neutral line', () => {
    expect(orderStatusLabel('PICKED_BY_ALIENS')).toBe('Статус: PICKED_BY_ALIENS')
  })

  it('says nothing was sent when the order carried no status', () => {
    expect(orderStatusLabel(null)).toBe('Не указано')
    expect(orderStatusLabel(undefined)).toBe('Не указано')
    expect(orderStatusLabel('')).toBe('Не указано')
  })
})

describe('orderActions', () => {
  it('offers cancel only while the order still waits for payment', () => {
    expect(orderActions('AWAITING_PAYMENT')).toEqual(['cancel'])
    for (const value of orderStatusValues.filter((status) => status !== 'AWAITING_PAYMENT')) {
      expect(orderActions(value)).not.toContain('cancel')
    }
  })

  it('offers a return once the order is paid or on its way', () => {
    expect(orderActions('PAID')).toEqual(['return'])
    expect(orderActions('SHIPPED')).toEqual(['return'])
    for (const value of ['AWAITING_PAYMENT', 'RETURN_REQUESTED', 'RETURNED', 'CANCELLED', 'EXPIRED']) {
      expect(orderActions(value)).not.toContain('return')
    }
  })

  it('offers nothing it cannot back up for an unknown or missing status', () => {
    expect(orderActions('PICKED_BY_ALIENS')).toEqual([])
    expect(orderActions(null)).toEqual([])
  })
})

describe('isOrderStatus / isAwaitingPayment', () => {
  it('recognises a status of the enum and nothing else', () => {
    expect(isOrderStatus('PAID')).toBe(true)
    expect(isOrderStatus('paid')).toBe(false)
    expect(isOrderStatus(undefined)).toBe(false)
  })

  it('names the one status worth polling', () => {
    expect(isAwaitingPayment('AWAITING_PAYMENT')).toBe(true)
    expect(isAwaitingPayment('PAID')).toBe(false)
    expect(isAwaitingPayment(null)).toBe(false)
  })
})
