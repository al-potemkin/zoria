import type { StockItemDto, StockPageDto } from '@/features/admin/stock/api'

/**
 * What a row of the warehouse table shows. The DTO is kept out of the components (AGENTS.md §5):
 * the snapshot marks every field optional, so the guessing happens once, here.
 *
 * A number that is missing stays `null` and is printed as a dash — the panel never estimates a
 * quantity. `available` in particular is computed by the backend and is never recalculated here
 * (`onHand - reserved` would be exactly the recalculation the requirements forbid).
 */
export type StockRow = {
  sku: string
  productId: string
  onHand: number | null
  reserved: number | null
  available: number | null
  /** Raw ISO text; the component decides the format (`formatDateTime`, as everywhere). */
  updatedAt: string
}

export type StockTableView = {
  rows: StockRow[]
  /** 0-based, exactly as the backend counted it. */
  page: number
  size: number
  totalElements: number
  totalPages: number
}

const toText = (value: string | undefined): string => (typeof value === 'string' ? value : '')

const toCount = (value: number | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

export function toStockRow(dto: StockItemDto): StockRow {
  return {
    sku: toText(dto.sku),
    productId: toText(dto.productId),
    onHand: toCount(dto.onHand),
    reserved: toCount(dto.reserved),
    available: toCount(dto.available),
    updatedAt: toText(dto.updatedAt),
  }
}

export function toStockView(dto: StockPageDto): StockTableView {
  return {
    rows: (dto.content ?? []).map(toStockRow),
    page: toCount(dto.page) ?? 0,
    size: toCount(dto.size) ?? 0,
    totalElements: toCount(dto.totalElements) ?? 0,
    totalPages: toCount(dto.totalPages) ?? 0,
  }
}
