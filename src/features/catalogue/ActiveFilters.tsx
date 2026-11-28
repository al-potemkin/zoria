import { X } from 'lucide-react'
import { formatPrice } from '@/lib/format'
import { genderLabel, scentLabel } from '@/lib/labels'
import { strings } from '@/lib/strings'
import type { CatalogueFilters } from '@/features/catalogue/filters'

/** One value the grid is currently filtered by, in the words the panel's own list uses. */
type Chip = {
  /** Category plus value, so two tags can never share a key. */
  key: string
  label: string
  remove: () => void
}

type ActiveFiltersProps = {
  filters: CatalogueFilters
  onToggle: (key: 'brand' | 'gender' | 'scent' | 'volume', value: string | number) => void
  onChange: (patch: Partial<CatalogueFilters>) => void
}

/**
 * What the catalogue is filtering by, as one removable tag per value, in the order the panel
 * lists its categories. A filter is then dropped where the results are, without hunting for
 * the checkbox that set it — which matters most on a phone, where the panel is behind a button
 * and a folded group shows nothing.
 *
 * It sits in the row of tools, next to the sort (owner request), so it takes the room the two
 * controls leave — `flex-1`, but `min-w-0` and a `basis` of its own so that what is left is
 * never too little: when the row cannot hold all three, the tags and the sort move to their
 * own line together rather than squeezing the tags into a column. Its `min-h-11` is the height
 * of the control beside it, so one line of tags stands on the same centre line as the sort,
 * and a second line — or a third — grows **downwards**, into room that belongs to nobody, and
 * the sort does not move (owner request). With no filters chosen there is no row at all — a
 * label for an empty strip would say nothing.
 *
 * It displays the URL and nothing else: removing a tag calls the same two functions a checkbox
 * calls, so there is still one source of truth.
 */
export function ActiveFilters({ filters, onToggle, onChange }: ActiveFiltersProps) {
  const chips: Chip[] = [
    ...filters.brand.map((value) => ({
      key: `brand:${value}`,
      label: value,
      remove: () => onToggle('brand', value),
    })),
    ...filters.scent.map((value) => ({
      key: `scent:${value}`,
      label: scentLabel(value),
      remove: () => onToggle('scent', value),
    })),
    ...filters.gender.map((value) => ({
      key: `gender:${value}`,
      label: genderLabel(value),
      remove: () => onToggle('gender', value),
    })),
    ...filters.volume.map((value) => ({
      key: `volume:${value}`,
      label: `${value} ${strings.catalogue.ml}`,
      remove: () => onToggle('volume', value),
    })),
  ]

  if (filters.priceMin !== undefined) {
    chips.push({
      key: 'price:min',
      label: `${strings.catalogue.priceFrom} ${formatPrice(filters.priceMin)}`,
      remove: () => onChange({ priceMin: undefined }),
    })
  }
  if (filters.priceMax !== undefined) {
    chips.push({
      key: 'price:max',
      label: `${strings.catalogue.priceTo} ${formatPrice(filters.priceMax)}`,
      remove: () => onChange({ priceMax: undefined }),
    })
  }
  if (filters.inStock) {
    chips.push({
      key: 'inStock',
      label: strings.catalogue.groups.inStock,
      remove: () => onChange({ inStock: false }),
    })
  }

  if (chips.length === 0) return null

  return (
    <div
      role="group"
      aria-label={strings.catalogue.activeFilters}
      className="min-h-11 min-w-0 flex-1 basis-40 flex flex-wrap content-start items-center gap-2"
    >
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.remove}
          aria-label={`${strings.catalogue.removeFilter}: ${chip.label}`}
          className="inline-flex min-h-9 items-center gap-1.5 border border-sand bg-cream px-3 text-sm text-ink transition-colors hover:border-accent hover:text-accent motion-reduce:transition-none pointer-coarse:min-h-11"
        >
          {chip.label}
          {/* The name of the control is in its aria-label; the cross only shows what pressing does. */}
          <X size={14} aria-hidden="true" className="shrink-0" />
        </button>
      ))}
    </div>
  )
}
