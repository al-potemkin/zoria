/**
 * The look the three management tables share (F10): one hairline language as the rest of the
 * app, but denser than the storefront, because a table a person reads row by row is not a
 * product grid. Written as class strings rather than a `<Table>` component: the columns of the
 * three panels differ enough that a generic cell API would only hide the markup it renders.
 *
 * On a narrow screen the wrapper scrolls instead of the rows collapsing into cards: an action
 * must never end up off-screen or in a menu (requirements, "Tables"), and six columns of
 * numbers do not fit in 375 px in either design.
 */
export const tableScrollClass = '-mx-5 overflow-x-auto px-5 sm:-mx-8 sm:px-8'
export const tableClass = 'w-full min-w-[820px] border-collapse text-left text-sm'

export const thClass =
  'border-b border-sand px-3 py-3 text-xs font-medium uppercase tracking-[0.12em] text-muted'
export const tdClass = 'border-b border-sand px-3 py-3 align-middle'

/** `whitespace-nowrap` is for the numbers and the moments: «1 200» must not break in half. */
export const tdNumberClass = `${tdClass} whitespace-nowrap tabular-nums`

/**
 * A row whose action is in flight keeps its content but stops responding: the manager should
 * see which row is waiting, and a second click must not become a second request.
 */
export const rowBusyClass = 'opacity-60'
