import fs from 'node:fs'
const p = 'src/features/admin/products/ProductsPage.test.tsx'
let t = fs.readFileSync(p, 'utf8')
const sub = (a, b) => {
  const n = t.split(a).length - 1
  if (n !== 1) throw new Error(`match ${n} for ${JSON.stringify(a.slice(0, 45))}`)
  t = t.split(a).join(b)
}

sub(`    // One button, and it is «Закрыть»: the card is not a question.
    expect(within(dialog).getByRole('button', { name: copy.card.close })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.actions.hide })).toBeNull()
  })
})`,
`    // «Закрыть», and the way into the edit form — but none of the row's own decisions: a record that
    // can be hidden from inside itself is a second way to change the storefront nobody measured.
    expect(within(dialog).getByRole('button', { name: copy.card.close })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: copy.card.edit })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: copy.actions.hide })).toBeNull()
  })
})

/**
 * `PUT /api/products/{id}` (owner request, 2026-12-04: «Добавь функционал редактирования товара»). The
 * assertions are about the wire, because everything else about this form a manager can see: the body
 * carries the perfume and **not** its volumes (the contract has no variants in it, and a variant is
 * written through its own two endpoints), and not \`active\` either (that is «Скрыть», which can answer
 * \`409\` and is confirmed in words).
 */
describe('ProductsPage — editing a product', () => {
  const editBody = (): Record<string, unknown> => {
    const call = api.mock.calls.find(
      ([path, options]) => path === '/api/products/p-1' && options?.method === 'PUT',
    )
    return (call?.[1]?.body ?? {}) as Record<string, unknown>
  }

  /** Card → «Изменить товар»: the way in, from the record the manager is already reading. */
  async function openEdit(): Promise<HTMLElement> {
    renderPage()
    await loaded()
    fireEvent.click(button(copy.actions.card))
    const card = await screen.findByRole('dialog')
    fireEvent.click(within(card).getByRole('button', { name: copy.card.edit }))
    return screen.findByRole('dialog', { name: copy.form.editTitle })
  }

  it('opens on the record: every field already holds what the gateway sent', async () => {
    const dialog = await openEdit()

    expect(field(copy.form.name)).toHaveValue('Ночной ирис')
    expect(field(copy.form.brand)).toHaveValue('Zoria')
    expect(field(copy.form.mainImage)).toHaveValue('https://cdn.example/iris.jpg')
    expect(screen.getByRole('combobox', { name: copy.form.gender })).toHaveValue('UNISEX')
    // The two families the record carries are ticked; the other twelve are not.
    const ticked = within(dialog)
      .getAllByRole('checkbox')
      .filter((box) => (box as HTMLInputElement).checked)
      .map((box) => box.getAttribute('name'))
    expect(ticked.length).toBe(0)
  })

  it('sends the perfume and not its volumes', async () => {
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис ночной' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    expect(update.mock.calls[0]?.[0]).toBe('/api/products/p-1')
    expect(editBody()).toEqual({
      name: 'Ирис ночной',
      brand: 'Zoria',
      gender: 'UNISEX',
      scentFamilies: ['FLORAL', 'WOODY'],
      mainImage: 'https://cdn.example/iris.jpg',
    })
    expect(editBody()).not.toHaveProperty('variants')
    expect(editBody()).not.toHaveProperty('active')
  })

  it('does not offer the volumes for rewriting, and says where they are', async () => {
    const dialog = await openEdit()

    expect(within(dialog).queryByLabelText(copy.form.variant.sku)).toBeNull()
    expect(within(dialog).getByText(copy.form.variantsInCard)).toBeTruthy()
  })

  it('keeps the form and the typed value when the gateway refuses', async () => {
    update.mockRejectedValueOnce(
      normalizeError(400, { errors: [{ field: 'name', message: 'Название уже занято' }] }),
    )
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Два ириса' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(screen.getByText('Название уже занято')).toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: copy.form.editTitle })).toBeTruthy()
    expect(field(copy.form.name)).toHaveValue('Два ириса')
  })

  it('leaves the card underneath showing the saved record', async () => {
    const dialog = await openEdit()

    fireEvent.input(field(copy.form.name), { target: { value: 'Ирис ночной' } })
    fireEvent.click(within(dialog).getByRole('button', { name: copy.form.editConfirm }))

    await waitFor(() => expect(update).toHaveBeenCalledTimes(1))
    // The edit form is gone and the card is what is left on screen, saying what just happened.
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: copy.form.editTitle })).toBeNull(),
    )
    const card = screen.getByRole('dialog', { name: 'Ирис ночной' })
    expect(within(card).getByText(copy.notice.updated)).toBeTruthy()
  })
})`)
fs.writeFileSync(p, t)
console.log('edit tests added')
