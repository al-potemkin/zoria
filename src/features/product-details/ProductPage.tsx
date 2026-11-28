import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { Page } from '@/components/layout/Page'
import { ErrorState } from '@/components/ui/ErrorState'
import { Price } from '@/components/ui/Price'
import { Skeleton } from '@/components/ui/Skeleton'
import { buttonClass } from '@/components/ui/button-styles'
import { genderLabel, scentLabel } from '@/lib/labels'
import { strings } from '@/lib/strings'
import { toAppError } from '@/lib/errors'
import { useProductDetail } from '@/features/product-details/queries'
import { resolveVariant, canAdd, toProductView } from '@/features/product-details/mappers'
import { ImageCarousel } from '@/features/product-details/ImageCarousel'
import { VolumeSelect } from '@/features/product-details/VolumeSelect'
import { AddToCartButton } from '@/features/product-details/AddToCartButton'

/**
 * Product page (F4). One perfume, its photographs, and its volumes — price, SKU and
 * availability belong to the selected variant, never to the product (AGENTS.md §7), and
 * all three are shown exactly as the backend sent them.
 */
export function ProductPage() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const productQuery = useProductDetail(id)

  /** What the user clicked. `null` means "show the volume the link asked for, or the default". */
  const [pickedSku, setPickedSku] = useState<string | null>(null)

  if (productQuery.isPending) return <ProductSkeleton />

  const error = productQuery.error ? toAppError(productQuery.error) : null

  if (error) {
    // Gone, deactivated or never existed: the customer needs one exit, not three states.
    if (error.status === 404) return <ProductNotFound />
    return (
      <Page>
        <ErrorState
          message={error.message}
          traceId={error.traceId}
          onRetry={() => void productQuery.refetch()}
        />
      </Page>
    )
  }

  const product = toProductView(productQuery.data)
  if (!product) return <ProductNotFound />

  const volumeParam = searchParams.get('volume')

  /**
   * The sizes on offer: only the ones the shop can actually ship (owner request). A volume
   * that is not in stock is not a choice, so it is not listed anywhere on this page; when
   * none of them are, the page states that once, where the choice would have been.
   */
  const orderable = product.variants.filter(canAdd)

  /**
   * Nothing to choose, and why: no size exists for this perfume at all, or every size there
   * is has been bought out. Stated where the menu would otherwise be — a page that cannot
   * sell this perfume offers neither a price nor a button.
   */
  const nothingOnOffer =
    orderable.length > 0
      ? null
      : product.variants.length === 0
        ? { text: strings.product.noVariants, tone: 'text-sm text-muted' }
        : { text: strings.catalogue.inStockPlate, tone: 'font-medium text-danger' }

  /**
   * What is displayed and what is added are always the same variant, so the price, the SKU
   * and the menu can never contradict one another. A link to a volume that is not on offer
   * cannot put it on the page: the first volume that is on offer is shown instead.
   */
  const variant = resolveVariant(
    orderable,
    pickedSku,
    volumeParam === null ? null : Number(volumeParam),
  )
  const alt = strings.catalogue.imageAlt
    .replace('{name}', product.name)
    .replace('{brand}', product.brand)

  return (
    <Page>
      <Link
        to="/catalogue"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-accent hover:underline"
      >
        <ChevronLeft size={16} aria-hidden="true" />
        {strings.product.back}
      </Link>

      {/* A small gap under «Вернуться в каталог»: the link belongs to the gallery above the
          fold, not to the space between the two columns. */}
      <div className="mt-2 grid gap-10 md:mt-3 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:items-start md:gap-14 lg:gap-20">
        <ImageCarousel images={product.images} alt={alt} />

        <div className="flex flex-col gap-8">
          <header className="flex flex-col">
            {/*
              Two lines, two voices (owner request): the brand first, in Inter, small and in
              upper case with wide letters — the way this app writes a brand everywhere else
              (a cart line, a filter group) — and the name under it as the page's one heading,
              in the serif it is sold by. The «<h1>» stays the product name alone, so the page
              keeps one unambiguous accessible heading.
            */}
            <div className="flex flex-col gap-1.5">
              {product.brand ? (
                <p className="font-sans text-[11px] uppercase tracking-[0.2em] text-muted">
                  {product.brand}
                </p>
              ) : null}
              <h1 className="font-serif text-3xl font-medium">{product.name}</h1>
            </div>

            {/* One column, not a row: «Пол:» above «Ароматика:» above «Описание:», labels in a
                left rail so the values start on the same line. The description is a fact about
                the perfume like the other two, so it lives in the same block. */}
            <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1.5 text-sm">
              <dt className="text-muted">{strings.product.genderLabel}</dt>
              <dd>{genderLabel(product.gender)}</dd>
              {product.scents.length > 0 ? (
                <>
                  <dt className="text-muted">{strings.product.scentsLabel}</dt>
                  <dd>{product.scents.map(scentLabel).join(', ')}</dd>
                </>
              ) : null}
              {product.description ? (
                <>
                  <dt className="text-muted">{strings.product.descriptionLabel}</dt>
                  <dd className="whitespace-pre-line leading-relaxed">{product.description}</dd>
                </>
              ) : null}
            </dl>
          </header>

          {/*
            Money, size, action, code — the order a decision is made in. Price, SKU and
            availability belong to the selected variant, never to the product (AGENTS.md §7).

            Only volumes the shop can ship are offered, so a chosen volume is always a volume
            that can be bought: a page that cannot sell this perfume shows neither price nor
            menu nor button — one statement instead, in the place the menu would occupy.
          */}
          <div className="border-t border-sand pt-6">
            {variant ? (
              // The one place this variant's price is written; it changes under the user's
              // fingers as the menu moves, so it is the page's live region.
              <p aria-live="polite" className="mb-5">
                <Price value={variant.price} className="text-2xl" />
              </p>
            ) : null}

            {nothingOnOffer ? (
              <p aria-live="polite" className={nothingOnOffer.tone}>
                {nothingOnOffer.text}
              </p>
            ) : (
              <VolumeSelect
                variants={orderable}
                selectedSku={variant?.sku ?? null}
                onSelect={setPickedSku}
              />
            )}

            {variant ? (
              <AddToCartButton product={product} variant={variant} className="mt-4" />
            ) : null}

            {/* The code is the receipt of the decision, so it is written after the press rather
                than before it: still the right edge of the menu's measure, still the size of
                the selected variant. */}
            {variant ? (
              <p className="mt-2 text-right text-[11px] text-muted">
                {strings.product.skuLabel}:{' '}
                <span className="font-medium">{variant.sku}</span>
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </Page>
  )
}

function ProductNotFound() {
  return (
    <Page>
      <div className="flex min-h-[50vh] flex-col items-start justify-center gap-4">
        <p className="font-serif text-5xl text-sand" aria-hidden="true">
          404
        </p>
        <h1 className="font-serif text-3xl">{strings.product.notFoundTitle}</h1>
        <p className="max-w-prose text-muted">{strings.product.notFoundHint}</p>
        <Link to="/catalogue" className={buttonClass('primary', 'mt-3 px-6')}>
          {strings.product.toCatalogue}
        </Link>
      </div>
    </Page>
  )
}

/** Roughly the measure of the real layout, so the page does not jump when data arrives. */
function ProductSkeleton() {
  return (
    <Page>
      <Skeleton className="h-4 w-32" />
      <div className="mt-8 grid gap-10 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-14 lg:gap-20">
        <div className="flex flex-col gap-3">
          <Skeleton className="aspect-3/4 w-full" />
          <div className="flex gap-2">
            <Skeleton className="aspect-square w-16 sm:w-20" />
            <Skeleton className="aspect-square w-16 sm:w-20" />
          </div>
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-4 h-8 w-32" />
          <Skeleton className="h-11 w-full max-w-sm" />
          <Skeleton className="h-11 w-56" />
        </div>
      </div>
    </Page>
  )
}
