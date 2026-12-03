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
/** Letting the browser size the columns, which is right while every column is short. */
export const tableClass = 'w-full min-w-[820px] border-collapse text-left text-sm'

/**
 * The same table with its columns **fixed** (owner request, 2026-12-03), which is right where the
 * content is free to be long: under the browser's own layout a column is as wide as what is put in
 * it, so one long article number or one long perfume name moved every column beside it — and moved
 * the whole table between one page and the next, a different set of positions to scan each time.
 * With `table-fixed` and a `<colgroup>` no cell has a say in a measure: content wraps inside the
 * column it was given.
 *
 * The price is stated rather than hidden: every column now carries a measure, so the table's
 * minimum width grew from 820 px to `min-w-[1170px]` and the sideways scroll begins about 350 px
 * earlier. It is the honest cost of keeping seven columns, their headers and two buttons on a row
 * of that table readable at the same time.
 */
export const tableFixedClass =
  'w-full min-w-[1170px] table-fixed border-collapse text-left text-sm'

/**
 * The orders table (F10c): the same fixed layout as `tableFixedClass`, a different measure, because
 * the columns differ — five read-only ones and one that carries up to three buttons («Подробнее»,
 * «Подтвердить возврат», «Отклонить возврат») on one line. 1208 px is chosen so the full-width panel
 * still fits a 1280 px laptop without a sideways scrollbar (32 px of page padding on each side).
 *
 * A second constant and not a parameter on purpose: a class assembled at run time
 * (`min-w-[${width}px]`) is invisible to Tailwind's scanner and would not exist in the built CSS.
 * Each panel's own test asserts that its `<colgroup>` adds up to its own minimum.
 */
export const ordersTableClass =
  'w-full min-w-[1208px] table-fixed border-collapse text-left text-sm'

/**
 * The products table (F10a): eight columns — a thumbnail, five fields, the variant count and two row
 * actions — so it is the widest of the three panels and still the same arithmetic as `ordersTableClass`:
 * 64 + 248 + 144 + 112 + 128 + 136 + 152 + 224 = **1 208 px**, which is what a 1 280 px laptop leaves
 * after the page's own padding. A `<colgroup>` in the page asserts the sum (see `ProductsPage.test.tsx`),
 * because a column changed on its own quietly reintroduces the sideways scroll these measures exist to
 * avoid.
 *
 * `224` is not chosen for looks: «Карточка» and «Активировать» on one line is the longest pair the panel
 * can render, and "actions are never stacked" is a rule of this project.
 */
export const productsTableClass =
  'w-full min-w-[1208px] table-fixed border-collapse text-left text-sm'

export const thClass =
  'border-b border-sand px-3 py-3 text-xs font-medium uppercase tracking-[0.12em] text-muted'
export const tdClass = 'border-b border-sand px-3 py-3 align-middle'

/** `whitespace-nowrap` is for the numbers and the moments: «1 200» must not break in half. */
export const tdNumberClass = `${tdClass} whitespace-nowrap tabular-nums`

/**
 * The article column: `break-all` is what keeps a long code inside the measure the `<colgroup>`
 * gave it — the code may break where it must, so the row grows by a line and the table never
 * changes shape. `text-xs` because an article is read, not admired, and it is the longest thing in
 * its column; the `font-normal` keeps the `<th>` of the row from coming back bold — **Tailwind's
 * preflight does not reset `<th>`**, a cell heading is not a heading here.
 */
export const tdCodeClass = `${tdClass} break-all text-xs font-normal`

/**
 * A product name wraps at spaces; a name with one word longer than the column is the case that
 * would still push, so the measure wins: `[overflow-wrap:anywhere]` breaks a word only when it
 * cannot fit anywhere else (this is the one place `break-all` would be wrong — a name is prose).
 * Written as an arbitrary property because **Tailwind v4 has no `break-anywhere`**: the utility
 * silently generates nothing.
 */
export const tdNameClass = `${tdClass} [overflow-wrap:anywhere]`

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

/**
 * A row that is not on the storefront (F10a: the requirements ask that hidden products be visually
 * muted). The same measure as a busy row and a separate name on purpose — one says «this row is
 * waiting for the gateway», the other «this row is off the shop window», and whichever of the two a
 * designer wants to change should not change the other by accident.
 */
export const rowHiddenClass = 'opacity-60'
