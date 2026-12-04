import { ManageTabs } from './ManageTabs'

/**
 * The first line of a management panel: its title with the hairline under it and, from `md` up, the
 * way to the other two panels on the same line, right aligned (owner request, 2026-12-04: «Кнопки
 * «Товары» «Остатки» «Заказы» должны находится на одном уровне с «Товары» с выравниванием по правой
 * стороне. Сделай так же на страницах Остатки и Заказы»).
 *
 * The same pass, the next day: «добавь разделитель после заголовка как после Кабинета», and a day
 * after that «разделитель … почему-то такой короткий» — so the title line carries the one rule the
 * cabinet's «Кабинет» and the catalogue's «Каталог» carry (`border-sand`, `pb-2`); one component says
 * it for all three panels.
 *
 * The rule sits on the **line**, not on the `<h1>`, and that is the whole of the second remark. It is
 * the standard class, but here the title shares its row with the panel switcher, which makes the
 * `<h1>` a flex item — and a flex item is only as wide as its text, so the hairline stopped after the
 * word «Товары». On the cabinet the title is a block of its own, which is why the same class there
 * spans the page. A rule that follows a word is a decoration; a rule in this app closes a section
 * across the container, so the row wears it.
 *
 * Two things left this line on the same day, and both were said about it directly.
 *
 * «убери кнопку Кабинет» — there is no account button here any more. The cabinet is reachable from
 * the header like everything else; a second way into it, sitting on a panel where a manager is
 * working with other people's orders, only asked to be ignored.
 *
 * «переключатель … спрячь в бургер-меню» — below `md` there is no right edge to align to and the row
 * would wrap under the title, so from there down the switcher is not in this line at all: it lives
 * in the site header's burger, next to the other links (`Header`), which is where a person on a
 * phone looks for a way to another page. Hiding it in both places is not the deal: `ManageTabs`
 * decides which panels to offer, this component only decides where they are.
 */
export function PanelHeader({ title }: { title: string }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-b border-sand pb-2">
      <h1 className="font-serif text-[clamp(1.9rem,1.2vw+1.4rem,2.4rem)] leading-tight">{title}</h1>
      <div className="hidden md:block">
        <ManageTabs />
      </div>
    </div>
  )
}
