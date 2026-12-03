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
 * The article column: one measure whatever the SKU says (owner request, 2026-12-02 — a long
 * article number must not squeeze the columns next to it). `w-48` states the measure and
 * `break-all` is what makes the promise stick: a code may break where it must, so the column
 * never grows and the table never changes shape between two rows of the same screen. `text-xs`
 * because an article is read, not admired, and it is the longest thing in its column; the
 * `font-normal` keeps the `<th>` of the row from coming back bold — a cell heading is not a
 * heading here.
 */
export const tdCodeClass = `${tdClass} w-48 break-all text-xs font-normal`

/** Actions are never stacked: a button under another is a button off-screen (requirements). */
export const tdActionsClass = `${tdClass} whitespace-nowrap`

/**
 * The rule of the last row, for a table whose neighbour below already draws one — the pager's
 * `border-t` and the row's `border-b` four pixels apart read as a mistake, not as a rhythm.
 */
export const noLastRowRuleClass = '[&>tbody>tr:last-child>*]:border-b-0'

/**
 * A row whose action is in flight keeps its content but stops responding: the manager should
 * see which row is waiting, and a second click must not become a second request.
 */
export const rowBusyClass = 'opacity-60'
