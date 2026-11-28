import { useEffect, useId, useState, type ReactNode } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { genderLabel, scentLabel } from '@/lib/labels'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { scrollbarSkin } from '@/features/catalogue/filter-styles'
import type { CatalogueFilters, FacetsDto } from '@/features/catalogue/filters'

type FilterPanelProps = {
  filters: CatalogueFilters
  facets: FacetsDto | undefined
  isLoading: boolean
  hasFilters: boolean
  onToggle: (key: 'brand' | 'gender' | 'scent' | 'volume', value: string | number) => void
  onChange: (patch: Partial<CatalogueFilters>) => void
  onReset: () => void
}

const PRICE_DEBOUNCE_MS = 300

/**
 * Ten option rows are all the height a group may take; the rest is reached by scrolling
 * inside the group. 44 px is one row (the touch target), so the numbers here are the row
 * count and the row height — nothing else.
 */
const visibleOptions = 10
const optionRowRem = 2.75
const optionsMaxHeight = `${visibleOptions * optionRowRem}rem`

/**
 * Filters are rendered from `GET /api/products/filters` — brands, values and counts come
 * from the backend, never computed here. A value with count 0 stays visible and
 * selectable, just muted. The frontend only sends the selection; the combination logic
 * (OR inside a filter, AND between filters) belongs to the backend.
 *
 * Every many-option category is a native `<details>`: the customer can fold what they do not
 * need, and the disclosure, its keyboard and its announcement come from the platform, not
 * from us. The one availability switch is not folded — it has nothing to reveal.
 */
export function FilterPanel({
  filters,
  facets,
  isLoading,
  hasFilters,
  onToggle,
  onChange,
  onReset,
}: FilterPanelProps) {
  /** Brand search is a display filter only: the URL keeps whatever is actually selected. */
  const [brandQuery, setBrandQuery] = useState('')

  const brands = facetValues(facets?.brands)
  const query = brandQuery.trim().toLowerCase()
  const visibleBrands = brands.filter(
    ({ value }) => query === '' || value.toLowerCase().includes(query) || filters.brand.includes(value),
  )

  return (
    <div className="flex flex-col">
      <Group
        title={strings.catalogue.groups.brand}
        query={brandQuery}
        onQueryChange={setBrandQuery}
        placeholder={strings.catalogue.searchBrandPlaceholder}
        searchLabel={strings.catalogue.searchBrand}
      >
        {isLoading ? (
          <LoadingOptions />
        ) : visibleBrands.length === 0 ? (
          <p className="py-3 text-sm text-muted">{strings.catalogue.empty}</p>
        ) : (
          visibleBrands.map((facet) => (
            <Option
              key={facet.value}
              label={facet.value}
              count={facet.count}
              checked={filters.brand.includes(facet.value)}
              onChange={() => onToggle('brand', facet.value)}
            />
          ))
        )}
      </Group>

      <Group title={strings.catalogue.groups.scent}>
        {isLoading ? (
          <LoadingOptions />
        ) : (
          facetValues(facets?.scents).map((facet) => (
            <Option
              key={facet.value}
              label={scentLabel(facet.value)}
              count={facet.count}
              checked={filters.scent.includes(facet.value)}
              onChange={() => onToggle('scent', facet.value)}
            />
          ))
        )}
      </Group>

      <Group title={strings.catalogue.groups.gender}>
        {isLoading ? (
          <LoadingOptions />
        ) : (
          facetValues(facets?.genders).map((facet) => (
            <Option
              key={facet.value}
              label={genderLabel(facet.value)}
              count={facet.count}
              checked={filters.gender.includes(facet.value)}
              onChange={() => onToggle('gender', facet.value)}
            />
          ))
        )}
      </Group>

      <Group title={strings.catalogue.groups.volume}>
        {isLoading ? (
          <LoadingOptions />
        ) : (
          facetValues(facets?.volumes).map((facet) => (
            <Option
              key={facet.value}
              label={`${facet.value} ${strings.catalogue.ml}`}
              count={facet.count}
              checked={filters.volume.includes(facet.value)}
              onChange={() => onToggle('volume', facet.value)}
            />
          ))
        )}
      </Group>

      <Group title={strings.catalogue.groups.price}>
        <PriceGroup filters={filters} bounds={facets?.price} onChange={onChange} />
      </Group>

      {/*
        One checkbox is not a category to fold, and it does not need a heading of its own —
        the control already says «В наличии». It stays on screen, below the groups, always.
      */}
      <div className="border-t border-sand py-1">
        <Option
          label={strings.catalogue.groups.inStock}
          count={facets?.inStockCount}
          checked={filters.inStock}
          onChange={() => onChange({ inStock: !filters.inStock })}
        />
      </div>

      {/*
        Reset sits directly under the controls it clears — close enough to be read as one of
        them rather than as a button parked at the foot of the column. Below the groups and
        always rendered: the way out of a filter should not be something the customer has to
        discover by selecting one first. It stays inert while nothing is chosen, because
        `reset` rewrites the whole URL — the chosen sort included.
      */}
      <div className="pb-2 pt-1">
        <Button
          variant="ghost"
          className="w-full justify-center"
          onClick={onReset}
          disabled={!hasFilters}
        >
          {strings.catalogue.reset}
        </Button>
      </div>
    </div>
  )
}

/**
 * The snapshot makes `value` optional on a facet. An option without a value cannot be
 * asked for over the wire, so it is not rendered — and the compiler stops pretending.
 */
function facetValues<T>(
  facets: Array<{ value?: T; count?: number }> | undefined,
): Array<{ value: T; count?: number }> {
  return (facets ?? []).filter(
    (facet): facet is { value: T; count?: number } => facet.value !== undefined,
  )
}

/**
 * One category: a hairline, the title as the control that folds it, and a list of options
 * under it that never grows past ten rows. The title keeps the group's semantics — the
 * options name it as their group — while being the thing the customer presses.
 *
 * A folded header says only which category it hides. What is filtering the grid is written
 * once, as the tags above the results, so the same values never live in two places that can
 * drift apart — and a fold stays a fold.
 */
function Group({
  title,
  children,
  query,
  onQueryChange,
  placeholder,
  searchLabel,
}: {
  title: string
  children: ReactNode
  /** Present only where a list can outgrow ten rows: brands. */
  query?: string
  onQueryChange?: (value: string) => void
  placeholder?: string
  searchLabel?: string
}) {
  const [open, setOpen] = useState(true)
  const titleId = useId()

  return (
    <details
      className="border-t border-sand first:border-t-0"
      aria-labelledby={titleId}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex min-h-11 cursor-pointer list-none select-none items-center gap-2 pt-3 pb-1 text-[11px] uppercase tracking-[0.2em] text-muted [&::-webkit-details-marker]:hidden">
        <span id={titleId} className="shrink-0">
          {title}
        </span>
        <span aria-hidden="true" className="min-w-0 flex-1" />
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
            open ? 'rotate-180' : ''
          }`}
        />
      </summary>

      {onQueryChange ? (
        <div className="relative">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={query ?? ''}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={placeholder}
            aria-label={searchLabel}
            className="min-h-11 w-full border border-sand bg-ivory py-1 pl-9 pr-3 text-sm text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
          />
        </div>
      ) : null}

      {/*
        `<details>` is the group and carries its name; this box only clips the list to ten
        rows. It is as wide as the group and no wider (owner request): its scrollbar, which
        used to sit 6 px past the group's right edge, now falls inside the group's own measure,
        and `scrollbar-gutter: stable` reserves that measure whether or not this list is long
        enough to scroll, so the rows of every group are one width and do not jump when a
        filter starts to bite.

        The horizontal room a clipped scroll box eats from a focus ring is given back on the
        left only — that is where the row's one control, the checkbox, sits; nothing is
        focusable and nothing is drawn flush at the right edge, so the right side has nothing
        to give room to and stays with the group.
      */}
      <div
        className={`-ml-1.5 mt-1 overflow-y-auto overscroll-contain pl-1.5 pb-4 [scrollbar-gutter:stable] ${scrollbarSkin}`}
        style={{ maxHeight: optionsMaxHeight }}
      >
        <div className="flex flex-col">{children}</div>
      </div>
    </details>
  )
}

/**
 * The one checkbox of the catalogue — the design the availability control introduced: a
 * hairline square that fills with the accent and takes an ivory tick. It stays a real
 * checkbox: keyboard, focus ring, accessible name and the whole line as the target are
 * native, only the paint is replaced, which is why the tick is `pointer-events-none`.
 */
function Option({
  label,
  count,
  checked,
  onChange,
}: {
  label: string
  count: number | undefined
  checked: boolean
  onChange: () => void
}) {
  // Count 0 is muted but stays visible and selectable (requirements §1).
  const zero = count === 0
  return (
    <label
      className={`flex min-h-11 cursor-pointer items-center gap-2.5 text-sm ${
        zero ? 'text-muted opacity-70' : 'text-ink'
      }`}
    >
      <span className="relative inline-flex size-5 shrink-0 items-center justify-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className="peer size-5 cursor-pointer appearance-none rounded-sm border border-sand bg-ivory transition-colors checked:border-accent checked:bg-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent motion-reduce:transition-none"
        />
        <Check
          size={12}
          aria-hidden="true"
          className="pointer-events-none absolute text-ivory opacity-0 transition-opacity peer-checked:opacity-100 motion-reduce:transition-none"
        />
      </span>

      <span>{label}</span>
      {count !== undefined ? <span className="text-muted">({count})</span> : null}
    </label>
  )
}

function LoadingOptions() {
  return (
    <div className="flex flex-col gap-3 py-2">
      {Array.from({ length: 3 }, (_, index) => (
        <Skeleton key={index} className="h-3 w-2/3" />
      ))}
    </div>
  )
}

type PriceInput = { min: string; max: string }

const priceText = (value: number | undefined): string => (value === undefined ? '' : String(value))

const clamp = (value: number, low: number, high: number): number =>
  Math.min(Math.max(value, low), high)

/** Only digits are kept: the fields have no steppers and cannot hold "12e5" or "3 400,". */
const digitsOnly = (value: string): string => value.replace(/\D/g, '')

/**
 * A typed price cannot leave the range the backend reported for the active filters: anything
 * above the upper limit is pulled back to it, so a field and the slider under it agree and a
 * search for prices nobody sells is never sent.
 */
function boundedDigits(value: string, cap: number | undefined): string {
  const digits = digitsOnly(value).replace(/^0+(?=\d)/, '').slice(0, 9)
  if (cap === undefined) return digits
  const limit = Math.max(0, Math.floor(cap))
  return Number(digits || 0) > limit ? String(limit) : digits
}

function parsePrice(value: string): number | undefined {
  const parsed = Number(value.trim())
  return value.trim() === '' || !Number.isFinite(parsed) || parsed < 0 ? undefined : parsed
}

const knownBound = (value: number | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value)

/**
 * Price has two entrances to one state, so both stay in step: two fields for an exact value
 * and a two-handled slider for the rough one.
 *
 * The slider is drawn on the backend's `price.min`/`price.max` — those are the prices the
 * catalogue actually has, and inventing a scale would promise a range that may not exist, so
 * without both bounds the fields stay alone. The handles are two real `input[type=range]`
 * stacked on a drawn track: their keyboard, focus and announcements are native, only the
 * paint is ours. Typing and dragging share one debounce — nobody wants a request per key.
 */
function PriceGroup({
  filters,
  bounds,
  onChange,
}: {
  filters: CatalogueFilters
  bounds: FacetsDto['price']
  onChange: (patch: Partial<CatalogueFilters>) => void
}) {
  const committedMin = priceText(filters.priceMin)
  const committedMax = priceText(filters.priceMax)
  const [input, setInput] = useState<PriceInput>({ min: committedMin, max: committedMax })
  const [adopted, setAdopted] = useState<PriceInput>({ min: committedMin, max: committedMax })

  // React's documented way to adopt changed props — a reset, the back button, a shared link.
  // Adjusting during render beats an effect: no extra paint with stale digits.
  if (adopted.min !== committedMin || adopted.max !== committedMax) {
    const next = { min: committedMin, max: committedMax }
    setAdopted(next)
    setInput(next)
  }

  const nextMin = parsePrice(input.min)
  const nextMax = parsePrice(input.max)

  useEffect(() => {
    if (nextMin === filters.priceMin && nextMax === filters.priceMax) return

    const timer = setTimeout(
      () => onChange({ priceMin: nextMin, priceMax: nextMax }),
      PRICE_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [nextMin, nextMax, filters.priceMin, filters.priceMax, onChange])

  /**
   * While typing, only the upper limit is enforced (waiting for the lower one would fight the
   * first digits of a valid price). Leaving the field completes the intent: the number is
   * pulled into the reported range, so an empty or tiny value becomes the real floor.
   */
  const snapToRange = (key: keyof PriceInput) => () =>
    setInput((current) => {
      const parsed = parsePrice(current[key])
      if (parsed === undefined || !knownBound(bounds?.min) || !knownBound(bounds?.max)) {
        return current
      }
      const value = clamp(parsed, bounds.min, bounds.max)
      return value === parsed ? current : { ...current, [key]: String(value) }
    })

  const field = (
    key: keyof PriceInput,
    label: string,
    placeholder: string | undefined,
  ) => (
    <input
      type="text"
      inputMode="numeric"
      value={input[key]}
      placeholder={placeholder}
      aria-label={label}
      onChange={(event) =>
        setInput((current) => ({
          ...current,
          [key]: boundedDigits(event.target.value, bounds?.max),
        }))
      }
      onBlur={snapToRange(key)}
      className="min-h-11 w-full min-w-0 border border-sand bg-ivory px-3 text-sm text-ink placeholder:text-muted focus:outline-none focus-visible:outline-none"
    />
  )

  const scaleLow = knownBound(bounds?.min) ? bounds.min : undefined
  const scaleHigh = knownBound(bounds?.max) ? bounds.max : undefined

  const fields = (
    <div className="flex items-center gap-2">
      {field(
        'min',
        strings.catalogue.priceMinLabel,
        knownBound(bounds?.min) ? String(bounds.min) : undefined,
      )}
      <span aria-hidden="true" className="text-muted">
        —
      </span>
      {field(
        'max',
        strings.catalogue.priceMaxLabel,
        knownBound(bounds?.max) ? String(bounds.max) : undefined,
      )}
    </div>
  )

  // A scale needs both ends from the backend; without them the two fields are the whole
  // control (and `min`/`max` of a real range would be invented data).
  if (scaleLow === undefined || scaleHigh === undefined || scaleHigh <= scaleLow) return fields

  const typedMin = parsePrice(input.min) ?? scaleLow
  const typedMax = parsePrice(input.max) ?? scaleHigh
  // Whatever was typed, the handles are drawn as a sane interval on the real scale.
  const handleMin = clamp(Math.min(typedMin, typedMax), scaleLow, scaleHigh)
  const handleMax = clamp(Math.max(typedMin, typedMax), scaleLow, scaleHigh)
  const span = scaleHigh - scaleLow
  const filledLeft = ((handleMin - scaleLow) / span) * 100
  const filledRight = ((scaleHigh - handleMax) / span) * 100

  /** Handles may meet but never cross: the lower one stops at the upper one. */
  const moveMin = (raw: string) =>
    setInput((current) => ({
      ...current,
      min: String(Math.min(Number(raw), parsePrice(current.max) ?? scaleHigh)),
    }))
  const moveMax = (raw: string) =>
    setInput((current) => ({
      ...current,
      max: String(Math.max(Number(raw), parsePrice(current.min) ?? scaleLow)),
    }))

  const handle = (label: string, value: number, onValue: (raw: string) => void, above: boolean) => (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={formatPrice(value)}
      min={scaleLow}
      max={scaleHigh}
      step={1}
      value={value}
      onChange={(event) => onValue(event.target.value)}
      style={{ zIndex: above ? 30 : 20 }}
      className="pointer-events-none absolute inset-0 h-11 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:pointer-events-auto [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-sand [&::-moz-range-thumb]:bg-ivory [&::-moz-range-track]:bg-transparent [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-sand [&::-webkit-slider-thumb]:bg-ivory [&::-webkit-slider-runnable-track]:bg-transparent"
    />
  )

  return (
    <div className="flex flex-col">
      {fields}

      <div className="relative mt-1 h-11">
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-sand"
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-accent"
          style={{ left: `${filledLeft}%`, right: `${filledRight}%` }}
        />
        {handle(strings.catalogue.priceMinLabel, handleMin, moveMin, filledLeft > 50)}
        {handle(strings.catalogue.priceMaxLabel, handleMax, moveMax, false)}
      </div>
    </div>
  )
}
