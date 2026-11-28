import { describe, expect, it } from 'vitest'
import {
  emptyAddress,
  emptyProfile,
  toAddressForm,
  toAddressRequest,
  toAddressView,
  toProfileRequest,
  toProfileView,
} from '@/features/account/mappers'
import { isPhoneValid, validateProfile } from '@/features/account/validators'
import type { ProfileDto } from '@/features/account/api'

/**
 * The whole point of these mappers is that the cabinet never has to ask "is this field there?".
 * The contract marks every field of `ProfileResponse` optional, so an absent value becomes an
 * empty string and nothing else — a made-up placeholder would be shown to the customer as data.
 */
describe('profile mappers', () => {
  it('turns an absent profile into four empty fields', () => {
    expect(toProfileView(undefined)).toEqual(emptyProfile)
    expect(toProfileView({})).toEqual(emptyProfile)
    expect(toProfileView({ firstName: null as unknown as string })).toEqual(emptyProfile)
  })

  it('keeps what the gateway sent', () => {
    const dto: ProfileDto = {
      firstName: 'Іван',
      lastName: 'Петренко',
      email: 'ivan@example.com',
      phone: '+380501234567',
    }
    expect(toProfileView(dto)).toEqual({
      firstName: 'Іван',
      lastName: 'Петренко',
      email: 'ivan@example.com',
      phone: '+380501234567',
    })
  })

  it('sends the address along with the profile, so a name change cannot drop it', () => {
    const address = toAddressView({ city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '01001' })

    expect(toProfileRequest({ ...emptyProfile, firstName: 'Іван' }, address)).toEqual({
      firstName: 'Іван',
      lastName: '',
      email: '',
      phone: '',
      address: { city: 'Київ', addressLine: 'Хрещатик, 22', postalCode: '01001' },
    })
  })

  it('trims the values it sends and keeps the rest of the object complete', () => {
    const request = toProfileRequest(
      { firstName: '  Іван ', lastName: '', email: ' ivan@example.com ', phone: ' +380501234567 ' },
      emptyAddress,
    )

    expect(request).toEqual({
      firstName: 'Іван',
      lastName: '',
      email: 'ivan@example.com',
      phone: '+380501234567',
      address: {},
    })
  })
})

describe('address mappers', () => {
  it('reads a missing address as no address', () => {
    expect(toAddressView(undefined)).toEqual(emptyAddress)
    expect(toAddressView(null).isEmpty).toBe(true)
  })

  it('reads an address whose lines are all blank as no address too', () => {
    expect(toAddressView({ city: '', addressLine: '', postalCode: '' }).isEmpty).toBe(true)
  })

  it('keeps a half-filled address, because that is what the customer saved', () => {
    const view = toAddressView({ city: 'Львів' })

    expect(view).toEqual({ city: 'Львів', addressLine: '', postalCode: '', isEmpty: false })
  })

  it('sends an empty object for «nothing», which is the only nothing the contract has', () => {
    expect(toAddressRequest(toAddressForm(emptyAddress))).toEqual({})
    expect(toAddressRequest({ city: '  ', addressLine: '', postalCode: '' })).toEqual({})
  })

  it('sends the three lines it was given', () => {
    expect(
      toAddressRequest({ city: 'Львів', addressLine: 'Січових Стрільців, 1', postalCode: '79000' }),
    ).toEqual({ city: 'Львів', addressLine: 'Січових Стрільців, 1', postalCode: '79000' })
  })
})

describe('phone rule', () => {
  it.each(['+380501234567', '+12345678', '+123456789012'])('accepts %s', (value) => {
    expect(isPhoneValid(value)).toBe(true)
  })

  /** Empty is not invalid: every field of the profile is optional in the contract. */
  it.each(['', '   '])('accepts the empty value %o', (value) => {
    expect(isPhoneValid(value)).toBe(true)
  })

  it.each(['380501234567', '+1234567', '+1234567890123', '+380 50 123 4567', '+380abc'])(
    'rejects %s',
    (value) => {
      expect(isPhoneValid(value)).toBe(false)
    },
  )

  it('names the phone field when it complains, and only it', () => {
    expect(validateProfile({ ...emptyProfile, phone: '123', email: 'wrong' })).toEqual({
      phone: expect.any(String),
    })
    expect(validateProfile(emptyProfile)).toEqual({})
  })
})
