import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { Page } from '@/components/layout/Page'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { buttonClass } from '@/components/ui/button-styles'
import { genderLabel, scentLabel } from '@/lib/labels'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { toAppError } from '@/lib/errors'
import { useProductDetail } from '@/features/product-details/queries'
import { resolveVariant, toProductView } from '@/features/product-details/mappers'
import { ImageCarousel } from '@/features/product-details/ImageCarousel'
import { VariantSelector } from '@/features/product-details/VariantSelector'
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
  const variant = resolveVariant(
    product.variants,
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
              Brand and name on one line, baseline-aligned; they wrap instead of overflowing when
              the name is long. The type is written once, on the row, so the pair cannot drift
              apart: same serif, same size, same weight — the brand is quieter by colour only.
              The «<h1>» stays the product name alone, so the page keeps one unambiguous
              accessible heading.
            */}
            <div className="flex flex-wrap items-baseline gap-x-2.5 font-serif text-3xl font-medium">
              {product.brand ? <p className="text-muted">{product.brand}</p> : null}
              <h1>{product.name}</h1>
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

          <div className="flex flex-col gap-5 border-t border-sand pt-6">
            <VariantSelector
              variants={product.variants}
              selectedSku={variant?.sku ?? null}
              onSelect={setPickedSku}
            />

            {/*
              Price on the left, the cart button on the right — one line for the decision. The
              chips name only a volume, so this is the only place its price is written, and it
              is the one thing on the page that changes under the user's fingers.

              A volume that cannot be bought gets neither: no price, no button. The line under
              this one already says «Нет в наличии», and a block with nothing inviting in it is
              the honest shape of «you cannot order this now».
            */}
            {variant?.inStock ? (
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <p aria-live="polite" className="font-serif text-2xl">
                  {variant.price === null
                    ? strings.common.notSpecified
                    : formatPrice(variant.price)}
                </p>

                <AddToCartButton product={product} variant={variant} />
              </div>
            ) : null}

            {/* Availability on the left, SKU on the right, on the line right below the button:
                one place to look at before deciding, and the SKU never jumps when the
                availability changes because the left slot is always there. */}
            {variant ? (
              <div className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                {variant.inStock ? (
                  <span aria-hidden="true" />
                ) : (
                  <span className="text-sm text-muted">{strings.catalogue.inStockPlate}</span>
                )}
                <p className="text-[11px] text-muted">
                  {strings.product.skuLabel}:{' '}
                  <span className="font-medium">{variant.sku}</span>
                </p>
              </div>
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
