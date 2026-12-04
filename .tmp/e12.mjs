import fs from 'node:fs'
const p = 'src/features/account/AccountPage.test.tsx'
let t = fs.readFileSync(p, 'utf8')
const sub = (a, b) => {
  const n = t.split(a).length - 1
  if (n !== 1) throw new Error(`match ${n} for ${JSON.stringify(a.slice(0, 45))}`)
  t = t.split(a).join(b)
}

// A fake observer: jsdom has no IntersectionObserver, and "the customer reached the end of the list" is
// the whole behaviour under test, so the test says so directly.
sub(`const summary: OrderSummaryDto = {`,
`/**
 * jsdom has no \`IntersectionObserver\`, and "the end of the list came into view" is precisely the thing
 * these tests are about (the buttons that used to answer it are gone — owner request, 2026-12-04). So
 * the observer is replaced by one that records what it was asked to watch and hands the moment over to
 * the test that asks for it.
 */
class FakeObserver {
  static built: FakeObserver[] = []
  targets: Element[] = []
  constructor(private callback: IntersectionObserverCallback) {
    FakeObserver.built.push(this)
  }
  observe(target: Element): void {
    this.targets.push(target)
  }
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
  /** The customer scrolled to the end. */
  reachEnd(): void {
    this.callback(
      this.targets.map((target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry),
      this as unknown as IntersectionObserver,
    )
  }
}

const observer = (): FakeObserver => {
  const last = FakeObserver.built.at(-1)
  if (!last) throw new Error('the history built no observer')
  return last
}

const summary: OrderSummaryDto = {`)

sub(`  ordersApi.fetchOrders.mockResolvedValue(listPage([summary]))
})`,
`  ordersApi.fetchOrders.mockResolvedValue(listPage([summary]))
  FakeObserver.built = []
  vi.stubGlobal('IntersectionObserver', FakeObserver)
})`)

sub(`  it('asks the gateway for the next page, 0-based as the contract says', async () => {
    ordersApi.fetchOrders.mockResolvedValue(listPage([summary], { totalElements: 21, totalPages: 2 }))

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())
    const nav = () =>
      within(historyCard()).getByRole('navigation', { name: strings.account.pagination })

    expect(within(nav()).getByRole('button', { name: strings.account.prevPage })).toBeDisabled()
    fireEvent.click(within(nav()).getByRole('button', { name: strings.account.nextPage }))

    await waitFor(() =>
      expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(1, 20, expect.anything()),
    )
    // Asked again, the list has no data for the new page yet, so the whole block (the nav with
    // it) is replaced — every look below therefore goes through the DOM of the moment.
    await waitFor(() => expect(nav()).toHaveTextContent('Страница 2 из 2'))
    expect(within(nav()).getByRole('button', { name: strings.account.nextPage })).toBeDisabled()
  })`,
`  /**
   * The rest of a long history arrives by itself now that the customer has reached the end of it
   * (owner request, 2026-12-04: «когда заказов много убери кнопки Далее/Назад и реализуй бесконечную
   * прокрутку»). Two things are asserted here and both of them are the request: the page asked for is
   * \`1\`, 0-based as the contract says, and the size is the one the requirements fix at 20.
   */
  it('asks the gateway for the next page when the list reaches its end', async () => {
    const second: OrderSummaryDto = { ...summary, id: 'order-2' }
    ordersApi.fetchOrders.mockImplementation(async (page: number) =>
      listPage(page === 0 ? [summary] : [second], { page, totalElements: 21, totalPages: 2 }),
    )

    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())
    expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(0, 20, expect.anything())

    // The buttons are gone, and with them the page counter: what is on screen is «the orders read so
    // far», and a sentence about page 2 of 2 would promise a list nobody can jump through.
    expect(within(historyCard()).queryByRole('navigation')).toBeNull()

    await act(async () => observer().reachEnd())

    await waitFor(() =>
      expect(ordersApi.fetchOrders).toHaveBeenLastCalledWith(1, 20, expect.anything()),
    )
    // The two pages are one list, not two: the second page is added under the first.
    await waitFor(() =>
      expect(within(historyCard()).getAllByRole('link')).toHaveLength(2),
    )
  })

  /** One page is the whole history, so there is nothing to fetch and no line saying there is. */
  it('does not watch for the end of a list that has no second page', async () => {
    renderPage()
    await waitFor(() => expect(row()).toBeInTheDocument())

    expect(ordersApi.fetchOrders).toHaveBeenCalledTimes(1)
    expect(FakeObserver.built).toHaveLength(0)
    expect(within(historyCard()).queryByText(strings.account.historyMore)).toBeNull()
  })`)
fs.writeFileSync(p, t)
console.log('account test updated')
