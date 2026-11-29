import { describe, expect, it } from 'vitest'
import type { CartLineView } from '@/features/cart/mappers'
import type { CabinetView } from '@/features/account/mappers'
import { payloadSignature, toDeliveryDefaults, toOrderRequest } from '@/features/checkout/mappers'
import { emptyDeliveryForm } from '@/features/checkout/schema'

const line = (overrides: Partial<CartLineView> = {}): CartLineView => ({
  sku: 'sku-50',
  productId: 'p-1',
  quantity: 2,
  name: 'Écharde',
  brand: 'Maison Zoria',
  volumeMl: 50,
  image: null,
  price: 3400,
  storedPrice: 3200,
  refreshState: 'ok',
  priceChanged: true,
  ...overrides,
})

const cabinet = (overrides: Partial<CabinetView> = {}): CabinetView => ({
  profile: { firstName: 'Оля', lastName: 'Петренко', email: 'olia@example.com', phone: '+380501234567' },
  address: { city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '01001', isEmpty: false },
  ...overrides,
})

const delivery = {
  recipientName: 'Оля Петренко',
  recipientPhone: '+380501234567',
  city: 'Київ',
  address: 'Хрещатик, 22',
}

describe('toOrderRequest', () => {
  it('sends intent only: SKU and quantity, never a price', () => {
    const payload = toOrderRequest([line(), line({ sku: 'sku-100', quantity: 1, price: 5100 })], delivery)

    expect(payload.items).toEqual([
      { sku: 'sku-50', quantity: 2 },
      { sku: 'sku-100', quantity: 1 },
    ])
    // The total and every price stay on the server; the browser does not get to claim them.
    expect(JSON.stringify(payload)).not.toMatch(/3400|5100|price|total/i)
  })

  it('carries the four delivery fields and nothing else', () => {
    const payload = toOrderRequest([line()], delivery)

    expect(payload.delivery).toEqual(delivery)
    expect(Object.keys(payload).sort()).toEqual(['delivery', 'items'])
    expect(Object.keys(payload.delivery).sort()).toEqual(['address', 'city', 'recipientName', 'recipientPhone'])
  })
})

describe('toDeliveryDefaults', () => {
  it('prefills name, phone and address from the profile', () => {
    expect(toDeliveryDefaults(cabinet())).toEqual(delivery)
  })

  it('joins only the parts of the name the profile has', () => {
    const onlyFirst = cabinet({ profile: { firstName: 'Оля', lastName: '', email: '', phone: '' } })
    expect(toDeliveryDefaults(onlyFirst).recipientName).toBe('Оля')
  })

  it('leaves the phone out when the stored one the order contract would reject', () => {
    // The cabinet accepts any `+` number; `POST /api/order` only `+380` + 9 digits.
    const stored = cabinet({ profile: { firstName: '', lastName: '', email: '', phone: '+38050123' } })
    expect(toDeliveryDefaults(stored).recipientPhone).toBe('')
  })

  it('is an empty form when there is no profile at all', () => {
    expect(toDeliveryDefaults(null)).toEqual(emptyDeliveryForm)
    expect(toDeliveryDefaults(undefined)).toEqual(emptyDeliveryForm)
  })

  it('prefills nothing from an empty address', () => {
    const noAddress = cabinet({
      address: { city: '', addressLine: '', postalCode: '', isEmpty: true },
    })
    const defaults = toDeliveryDefaults(noAddress)

    expect(defaults.city).toBe('')
    expect(defaults.address).toBe('')
  })
})

describe('payloadSignature', () => {
  it('is the same string for an identical payload and a different one when it changed', () => {
    const first = toOrderRequest([line()], delivery)
    const identical = toOrderRequest([line()], delivery)
    const oneMore = toOrderRequest([line({ quantity: 3 })], delivery)
    const otherAddress = toOrderRequest([line()], { ...delivery, city: 'Львів' })

    expect(payloadSignature(first)).toBe(payloadSignature(identical))
    expect(payloadSignature(first)).not.toBe(payloadSignature(oneMore))
    expect(payloadSignature(first)).not.toBe(payloadSignature(otherAddress))
  })
})
