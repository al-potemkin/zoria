/**
 * The TanStack keys of the management section, one module so a panel can invalidate the whole
 * section (the delayed reread, `useDelayedReread`) without naming another panel's endpoints.
 *
 * A table's own key holds its filters, because a page of the table with a filter is a different
 * answer, not a newer one.
 */
export const adminKeys = {
  all: ['admin'] as const,
  /**
   * One read of the catalogue per product id. The stock panel needs names today (the stock API
   * does not carry them); F10a will read products the same way, and the entry is shared.
   */
  product: (productId: string) => [...adminKeys.all, 'product', productId] as const,
}
