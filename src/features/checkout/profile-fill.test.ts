import { describe, expect, it } from 'vitest'
import type { OrderDto } from '@/features/orders/api'
import type { ProfileDto } from '@/features/account/api'
import { planProfileFill, splitRecipientName } from '@/features/checkout/profile-fill'

const order = (overrides: OrderDto = {}): OrderDto => ({
  id: 'o-1',
  status: 'AWAITING_PAYMENT',
  delivery: {
    recipientName: 'Оля Петренко-Коваль',
    recipientPhone: '+380501234567',
    city: 'Київ',
    address: 'Хрещатик, 22, кв. 5',
  },
  ...overrides,
})

describe('splitRecipientName', () => {
  it('cuts at the first space and keeps the rest as the surname', () => {
    expect(splitRecipientName('Оля Петренко-Коваль')).toEqual({ firstName: 'Оля', lastName: 'Петренко-Коваль' })
    expect(splitRecipientName('Иван Петренко Чумак')).toEqual({
      firstName: 'Иван',
      lastName: 'Петренко Чумак',
    })
  })

  it('keeps a single word as the first name', () => {
    expect(splitRecipientName('Zoria')).toEqual({ firstName: 'Zoria', lastName: '' })
    expect(splitRecipientName('')).toEqual({ firstName: '', lastName: '' })
  })
})

describe('planProfileFill', () => {
  it('fills an empty profile completely', () => {
    const fill = planProfileFill({}, order())

    expect(fill?.request).toEqual({
      firstName: 'Оля',
      lastName: 'Петренко-Коваль',
      email: '',
      phone: '+380501234567',
      address: { city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5', postalCode: '' },
    })
    expect(fill?.fields).toEqual(['firstName', 'lastName', 'phone', 'address.city', 'address.addressLine'])
  })

  it('treats a missing profile the same as an empty one', () => {
    expect(planProfileFill(null, order())?.request.firstName).toBe('Оля')
    expect(planProfileFill(undefined, order())?.request.phone).toBe('+380501234567')
  })

  it('never overwrites a value the customer typed, but completes the half that is empty', () => {
    const profile: ProfileDto = {
      firstName: 'Мария',
      lastName: '',
      email: 'maria@example.com',
      phone: '+380670000000',
      address: { city: 'Львів', addressLine: '', postalCode: '79000' },
    }

    const fill = planProfileFill(profile, order())

    expect(fill?.request).toEqual({
      firstName: 'Мария',
      lastName: 'Петренко-Коваль',
      email: 'maria@example.com',
      phone: '+380670000000',
      address: { city: 'Львів', addressLine: 'Хрещатик, 22, кв. 5', postalCode: '79000' },
    })
    expect(fill?.fields).toEqual(['lastName', 'address.addressLine'])
  })

  it('sends the complete object, so a name-only fill cannot lose the address', () => {
    const profile: ProfileDto = {
      firstName: 'Мария',
      lastName: '',
      email: 'maria@example.com',
      phone: '+380670000000',
      address: { city: 'Львів', addressLine: 'Свободы, 1', postalCode: '79000' },
    }

    const fill = planProfileFill(profile, order())

    expect(fill?.fields).toEqual(['lastName'])
    expect(fill?.request.address).toEqual({ city: 'Львів', addressLine: 'Свободы, 1', postalCode: '79000' })
    expect(fill?.request.email).toBe('maria@example.com')
  })

  it('asks for nothing when the profile already knows everything the order does', () => {
    const profile: ProfileDto = {
      firstName: 'Оля',
      lastName: 'Петренко-Коваль',
      email: 'olia@example.com',
      phone: '+380501234567',
      address: { city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5' },
    }

    expect(planProfileFill(profile, order())).toBeNull()
  })

  it('asks for nothing when the order carries no contact data either', () => {
    expect(planProfileFill({}, order({ delivery: undefined }))).toBeNull()
    expect(planProfileFill({}, order({ delivery: {} }))).toBeNull()
  })

  it('keeps the postal code it has and never invents one from the order', () => {
    // The order contract has no postal code at all (requirements §1).
    const fill = planProfileFill({ firstName: 'Оля', address: { postalCode: '01001' } }, order())

    expect(fill?.fields).toEqual(['lastName', 'phone', 'address.city', 'address.addressLine'])
    expect(fill?.request.address).toEqual({ city: 'Київ', addressLine: 'Хрещатик, 22, кв. 5', postalCode: '01001' })
  })

  it('sends an empty address object when neither side has one', () => {
    const fill = planProfileFill({ firstName: 'Оля', lastName: 'Иванова' }, order({ delivery: {} }))

    expect(fill).toBeNull()
  })
})
