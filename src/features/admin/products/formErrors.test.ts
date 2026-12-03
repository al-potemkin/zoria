import { describe, expect, it, vi } from 'vitest'
import { normalizeError } from '@/lib/errors'
import { strings } from '@/lib/strings'
import { applyProductFieldErrors, formPathOf } from './formErrors'

/**
 * "Server errors reach the form" (`admin-panel-requirements.md`): the gateway says *which* field is
 * wrong and the panel puts the sentence under that field rather than above the form. The nested rows are
 * where this gets interesting, because the API and react-hook-form spell the same path differently.
 */

/** The messages a `400` may carry, in the gateway's words — this app never writes them. */
function problem400(errors: { field?: string; message?: string }[]) {
  return normalizeError(400, { status: 400, errors })
}

describe('one path, two spellings', () => {
  it.each([
    ['variants[0].sku', 'variants.0.sku'],
    ['variants[12].volumeMl', 'variants.12.volumeMl'],
    ['gallery[3].value', 'gallery.3.value'],
    ['name', 'name'],
    ['mainImage', 'mainImage'],
  ] as const)('turns %s into what the form understands', (server, form) => {
    expect(formPathOf(server)).toBe(form)
  })
})

/** Records what the form was told, in the order it was told. */
function harness() {
  const writes: [string, string][] = []
  const setError = vi.fn((path: string, value: { message: string }) => {
    writes.push([path, value.message])
  }) as unknown as Parameters<typeof applyProductFieldErrors>[0]

  return { writes, setError }
}

describe('the gateway’s field messages land on the fields', () => {
  it('writes a scalar message under its own field', () => {
    const { writes, setError } = harness()

    const failure = applyProductFieldErrors(setError, problem400([{ field: 'name', message: 'Название занято' }]))

    expect(writes).toEqual([['name', 'Название занято']])
    expect(failure.hasFieldErrors).toBe(true)
  })

  it('writes a row’s message under that row’s field', () => {
    const { writes, setError } = harness()

    applyProductFieldErrors(
      setError,
      problem400([
        { field: 'variants[1].sku', message: 'Артикул уже используется' },
        { field: 'gallery[0].value', message: 'Ссылка недоступна' },
      ]),
    )

    expect(writes).toEqual([
      ['variants.1.sku', 'Артикул уже используется'],
      ['gallery.0.value', 'Ссылка недоступна'],
    ])
  })

  /** Every message found its field, so a sentence above the buttons would only repeat the form. */
  it('adds no sentence when the fields already say everything', () => {
    const { setError } = harness()

    const failure = applyProductFieldErrors(setError, problem400([{ field: 'brand', message: 'Заполните' }]))

    expect(failure.message).toBeNull()
  })

  /**
   * The requirement's wording is that a message with no matching field is never lost. It comes back to
   * the caller with the API's own field name in front of it, so a manager can repeat the sentence to
   * support instead of staring at a form that refuses valid input.
   */
  it('keeps a message about a field this form does not have', () => {
    const { writes, setError } = harness()

    const failure = applyProductFieldErrors(
      setError,
      problem400([
        { field: 'name', message: 'Название занято' },
        { field: 'color', message: 'Поле не распознаётся' },
      ]),
    )

    expect(writes).toEqual([['name', 'Название занято']])
    expect(failure.message).toBe('color: Поле не распознаётся')
    expect(failure.hasFieldErrors).toBe(true)
  })

  /**
   * A path that *looks* like one of ours but names a leaf the form never rendered stays visible too.
   * `stock` is the inventory service's word, not a product field: writing it into the form would send
   * the manager to a price box with a message about stock.
   */
  it('does not guess when a row’s field is not one of the form’s', () => {
    const { writes, setError } = harness()

    const failure = applyProductFieldErrors(setError, problem400([{ field: 'variants[0].stock', message: '?' }]))

    expect(writes).toEqual([])
    expect(failure.message).toBe('variants[0].stock: ?')
    expect(failure.hasFieldErrors).toBe(false)
  })

  it('does not guess when a message names no field at all', () => {
    const { setError } = harness()

    const failure = applyProductFieldErrors(setError, problem400([{ message: 'Форма не распознана' }]))

    expect(failure.message).toBe(strings.errors.status[400])
    expect(failure.hasFieldErrors).toBe(false)
  })
})

describe('an operation that failed rather than a field', () => {
  /**
   * A `409` describes the *operation* — the duplicate SKU or volume — and no field is wrong on its own.
   * So its sentence appears even when every message also found a field.
   */
  it('always says what a conflict did, beside the fields it points at', () => {
    const { writes, setError } = harness()
    const error = normalizeError(
      409,
      { status: 409, errors: [{ field: 'variants[0].sku', message: 'SKU already used' }] },
      { conflict: 'productCreate' },
    )

    const failure = applyProductFieldErrors(setError, error)

    expect(writes).toEqual([['variants.0.sku', 'SKU already used']])
    // The document's sentence for this operation, not the gateway's raw `detail`.
    expect(failure.message).toBe(strings.errors.conflict.productCreate)
    expect(failure.hasFieldErrors).toBe(true)
  })

  it('never shows the gateway’s own words for a conflict', () => {
    const { setError } = harness()
    const error = normalizeError(
      409,
      { status: 409, detail: 'Variants contain duplicate or already used SKU and volume values.' },
      { conflict: 'productCreate' },
    )

    expect(applyProductFieldErrors(setError, error).message).toBe(strings.errors.conflict.productCreate)
  })

  it('says something for a failure that carried no field at all', () => {
    const { setError } = harness()

    for (const [cause, expected] of [
      [normalizeError(500, { status: 500 }), strings.errors.status[500]],
      [normalizeError(403, { status: 403 }), strings.errors.status[403]],
      [new TypeError('fetch failed'), strings.errors.network],
    ] as const) {
      const failure = applyProductFieldErrors(setError, cause)

      expect(failure).toEqual({ message: expected, hasFieldErrors: false })
    }
  })
})
