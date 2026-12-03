import { Button } from '@/components/ui/Button'
import { strings } from '@/lib/strings'

type AdminPagerProps = {
  /**
   * 1-based, i.e. the number a person reads and the number the URL carries — the same shape the
   * catalogue pager has. The 0-based `page` of the wire is produced in `stock/filters.ts`.
   */
  page: number
  totalPages: number
  /** A page that is being fetched again must not be left to a second click. */
  isFetching: boolean
  onChange: (page: number) => void
}

/**
 * Server-side paging for the management tables (F10). Prev / next and «Страница N из M» — the
 * same shape the catalogue and the order history use, so a person who has paged once in this
 * app knows it; the numbers come from the backend's own `PageResponse`, never counted here.
 */
export function AdminPager({ page, totalPages, isFetching, onChange }: AdminPagerProps) {
  const label = strings.admin.table.page
    .replace('{current}', String(page))
    .replace('{total}', String(totalPages))

  return (
    <nav
      aria-label={strings.admin.table.pagination}
      className="mt-8 flex items-center justify-between gap-4 border-t border-sand pt-6"
    >
      <Button
        variant="secondary"
        disabled={page <= 1 || isFetching}
        onClick={() => onChange(page - 1)}
      >
        {strings.admin.table.prevPage}
      </Button>

      <span aria-live="polite" className="text-sm text-muted">
        {label}
      </span>

      <Button
        variant="secondary"
        disabled={page >= totalPages || isFetching}
        onClick={() => onChange(page + 1)}
      >
        {strings.admin.table.nextPage}
      </Button>
    </nav>
  )
}
