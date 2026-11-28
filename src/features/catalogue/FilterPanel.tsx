import { useEffect, useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Skeleton'
import { genderLabel, scentLabel } from '@/lib/labels'
import { strings } from '@/lib/strings'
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
 * Filters are rendered from `GET /api/products/filters` — brands, values and counts come
 * from the backend, never computed here. A value with count 0 stays visible and
 * selectable, just muted. The frontend only sends the selection; the combination logic
 * (OR inside a filter, AND between filters) belongs to the backend.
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
  return (
    <div className="flex flex-col">
      <Group title={strings.catalogue.groups.brand}>
        {isLoading ? (
          <LoadingOptions />
        ) : (
          facetValues(facets?.brands).map((facet) => (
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

      <PriceGroup
        filters={filters}
        bounds={facets?.price}
        onChange={onChange}
      />

      <Group title={strings.catalogue.groups.inStock} dense>
        <AvailabilityOption
          label={strings.catalogue.groups.inStock}
          count={facets?.inStockCount}
          checked={filters.inStock}
          onChange={() => onChange({ inStock: !filters.inStock })}
        />
      </Group>

      {/*
        Below the groups and always rendered: the way out of a filter should not be something
        the customer has to discover by selecting one first. It stays inert while nothing is
        chosen, because `reset` rewrites the whole URL — the chosen sort included.
      */}
      <div className="border-t border-sand pb-2 pt-4">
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

function Group({
  title,
  children,
  dense = false,
}: {
  title: string
  children: ReactNode
  /** One-control groups (availability) sit tighter under their heading than value lists. */
  dense?: boolean
}) {
  return (
    <fieldset className={`border-t border-sand ${dense ? 'pb-4 pt-3' : 'py-5'}`}>
      <legend className="text-[11px] uppercase tracking-[0.2em] text-muted">{title}</legend>
      <div className={`flex flex-col ${dense ? 'mt-0' : 'mt-2'}`}>{children}</div>
    </fieldset>
  )
}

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
      className={`flex min-h-11 cursor-pointer items-center gap-3 text-sm ${
        zero ? 'text-muted opacity-70' : 'text-ink'
      }`}
    >
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-accent" />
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

/**
 * The availability control, drawn instead of left to the browser default: a hairline square
 * that fills with the accent and an ivory tick when checked. It stays a real checkbox —
 * keyboard, focus ring and accessible name are native, and the whole line is the target —
 * only its paint is replaced, which is why the tick is `pointer-events-none`.
 */
function AvailabilityOption({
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
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-ink">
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

type PriceInput = { min: string; max: string }

const priceText = (value: number | undefined): string => (value === undefined ? '' : String(value))

function parsePrice(value: string): number | undefined {
  const parsed = Number(value.trim())
  return value.trim() === '' || !Number.isFinite(parsed) || parsed < 0 ? undefined : parsed
}

/**
 * The bounds shown as placeholders are the backend's current `price.min` / `price.max`.
 * Typing is debounced: nobody wants a request per keystroke.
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

  const field = (key: keyof PriceInput, placeholder: string) => (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      value={input[key]}
      placeholder={placeholder}
      aria-label={placeholder}
      onChange={(event) => setInput((current) => ({ ...current, [key]: event.target.value }))}
      className="min-h-11 w-full min-w-0 border border-sand bg-ivory px-3 text-sm text-ink placeholder:text-muted focus:outline-2 focus:outline-offset-2 focus:outline-accent"
    />
  )

  return (
    <fieldset className="border-t border-sand py-5">
      <legend className="text-[11px] uppercase tracking-[0.2em] text-muted">
        {strings.catalogue.groups.price}
      </legend>
      <div className="mt-3 flex items-center gap-2">
        {field('min', bounds?.min !== undefined ? String(bounds.min) : strings.catalogue.priceFrom)}
        <span aria-hidden="true" className="text-muted">
          —
        </span>
        {field('max', bounds?.max !== undefined ? String(bounds.max) : strings.catalogue.priceTo)}
      </div>
    </fieldset>
  )
}
