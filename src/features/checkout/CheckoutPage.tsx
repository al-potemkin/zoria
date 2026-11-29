import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { CheckoutComposition } from '@/features/checkout/CheckoutComposition'
import { CheckoutReview, type CheckoutNotice } from '@/features/checkout/CheckoutReview'
import { CheckoutSteps, type CheckoutStep } from '@/features/checkout/CheckoutSteps'
import { DeliveryFields } from '@/features/checkout/DeliveryFields'
import { toDeliveryDefaults, payloadSignature, toOrderRequest } from '@/features/checkout/mappers'
import { emptyDeliveryForm, deliveryFormSchema, type DeliveryForm } from '@/features/checkout/schema'
import { checkoutProfileOptions, useCreateOrder } from '@/features/checkout/queries'
import { useIdempotencyKey } from '@/features/checkout/idempotency'
import { useCartLines } from '@/features/cart/queries'
import { useCartStore } from '@/features/cart/cart-store'
import { Page } from '@/components/layout/Page'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/button-styles'
import { ErrorState } from '@/components/ui/ErrorState'
import { Skeleton } from '@/components/ui/Skeleton'
import { useBeforeUnload } from '@/components/ui/useBeforeUnload'
import { toAppError, type AppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

/** The only paths a delivery request can fail on; the server may prefix them (`delivery.city`). */
const formFields = ['recipientName', 'recipientPhone', 'city', 'address'] as const
type FormFieldName = (typeof formFields)[number]

/**
 * Checkout (requirements §1): composition → delivery → confirmation.
 *
 * The request carries intent only — variant SKUs, quantities and the delivery address. Prices
 * travel neither in the payload nor in the decision: the backend prices the order, which is why
 * the composition is refreshed and shown once more before the user confirms, and why a `409` is
 * a normal answer to expect here.
 */
export function CheckoutPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { views, summary, isRefreshing, refresh } = useCartLines()
  const lineCount = useCartStore((state) => state.lines.length)
  const create = useCreateOrder()
  const keyFor = useIdempotencyKey()

  const [step, setStep] = useState<CheckoutStep>('form')
  const [failure, setFailure] = useState<AppError | null>(null)
  /** The delivery values the user confirmed, and the cart as it looked before the refresh. */
  const [confirmed, setConfirmed] = useState<DeliveryForm | null>(null)
  const [seenCart, setSeenCart] = useState<string | null>(null)

  // Prefill reads the cabinet's cache entry; a profile we could not read prefills nothing and
  // the user types the four fields themselves (requirements §1: checkout must not stop here).
  const form = useForm<DeliveryForm>({
    resolver: zodResolver(deliveryFormSchema),
    mode: 'onBlur',
    defaultValues: () =>
      queryClient
        .fetchQuery(checkoutProfileOptions)
        .then((cabinet) => toDeliveryDefaults(cabinet))
        .catch(() => emptyDeliveryForm),
  })

  const blocked = views.some((line) => line.refreshState === 'unavailable')
  const unconfirmed = views.some((line) => line.refreshState === 'pending')
  const busy = create.isPending
  const cartState = views
    .map((line) => `${line.sku}:${line.quantity}:${line.price}:${line.refreshState}`)
    .join(';')
  const updated = seenCart !== null && seenCart !== cartState

  useBeforeUnload(busy)

  /** Step one → step two: take the snapshot, then let the server have the last word. */
  async function toReview(values: DeliveryForm): Promise<void> {
    setFailure(null)
    setConfirmed(values)
    setSeenCart(cartState)
    setStep('confirm')
    await refresh().catch(() => undefined)
  }

  async function send(values: DeliveryForm): Promise<void> {
    if (create.isPending) return

    setFailure(null)
    // A line the warehouse cannot supply is never sent: it is listed on screen instead.
    const orderable = views.filter((line) => line.refreshState !== 'unavailable')
    const payload = toOrderRequest(orderable, values)

    try {
      const order = await create.mutateAsync({
        payload,
        // The same payload retries under the same key; a changed one starts a new attempt.
        idempotencyKey: keyFor(payloadSignature(payload)),
      })
      navigate(`/orders/${order.id}`, { replace: true })
    } catch (error) {
      const appError = toAppError(error)
      setFailure(appError)
      if (showFieldErrors(appError)) setStep('form')
    }
  }

  /** `400 errors[]` belong under the field they name, not in a banner. */
  function showFieldErrors(error: AppError): boolean {
    let mapped = false

    for (const [path, message] of Object.entries(error.fieldErrors)) {
      const name = path.split('.').at(-1)
      if (!(formFields as readonly string[]).includes(name ?? '')) continue

      form.setError(name as FormFieldName, { message })
      mapped = true
    }
    return mapped
  }

  function editDelivery(): void {
    setFailure(null)
    setStep('form')
  }

  if (lineCount === 0) {
    return (
      <Page>
        <h1 className="text-3xl">{strings.checkout.title}</h1>
        <div className="mt-8 flex flex-col items-start gap-6 border-t-2 border-ink pt-10">
          <h2 className="text-xl">{strings.cart.empty}</h2>
          <p className="max-w-prose text-muted">{strings.cart.emptyHint}</p>
          <Link to="/catalogue" className={buttonClass('primary')}>
            {strings.cart.toCatalogue}
          </Link>
        </div>
      </Page>
    )
  }

  const notice: CheckoutNotice | null = blocked
    ? { tone: 'danger', title: strings.checkout.blocked.title, hint: strings.checkout.blocked.hint }
    : updated
      ? { tone: 'info', title: strings.checkout.updated.title, hint: strings.checkout.updated.hint }
      : null

  return (
    <Page>
      <header className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <h1 className="text-3xl">{strings.checkout.title}</h1>
        <Link to="/cart" className="text-sm text-accent underline-offset-4 hover:underline">
          {strings.checkout.backToCart}
        </Link>
      </header>

      <CheckoutSteps step={step} />

      <form
        className="mt-10"
        onSubmit={form.handleSubmit(
          (values) => (step === 'form' ? toReview(values) : send(values)),
          () => setStep('form'),
        )}
      >
        <CheckoutComposition
          views={views}
          summary={summary}
          provisional={isRefreshing || unconfirmed}
          plain={step === 'confirm'}
        />

        {step === 'form' ? (
          <section
            aria-labelledby="checkout-delivery"
            // `.content-in` — the step below the composition changes as a step (owner request):
            // the review fading in says “this is the next thing”, not “the page reloaded”.
            className="content-in mt-14"
          >
            {/* `text-base`, not the `text-xs` of a field label: since the field names themselves
                wear the small capitals, the section title has to be one step above them. */}
            <h2
              id="checkout-delivery"
              className="text-base uppercase tracking-[0.2em] text-muted"
            >
              {strings.checkout.deliveryTitle}
            </h2>

            {form.formState.isLoading ? (
              // The fields arrive with the profile, so nothing can be typed into a field that
              // is about to be filled — the values a user starts to type would be reset.
              <div aria-busy="true" className="mt-6 max-w-3xl">
                <p className="text-sm text-muted">{strings.checkout.loadingFields}</p>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  {[0, 1, 2, 3].map((index) => (
                    // One field, measured: label 16px + 6px + input 44px + 6px + the reserved
                    // message line 21px. The bars reproduce that height so the form does not
                    // move when the real fields replace them.
                    <div key={index} className="flex flex-col gap-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-11 w-full" />
                      {/* The line a validation message will occupy — reserved, nothing to shimmer. */}
                      <div className="h-[1.3125rem]" />
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="content-in mt-6 max-w-3xl">
                  <DeliveryFields form={form} busy={busy} />
                </div>

                <Button type="submit" className="mt-8 px-8" disabled={blocked || busy} aria-busy={busy}>
                  {strings.checkout.toConfirm}
                </Button>

                {blocked ? <p className="mt-3 text-sm text-danger">{strings.cart.checkoutBlocked}</p> : null}
              </>
            )}
          </section>
        ) : (
          <CheckoutReview
            delivery={confirmed ?? emptyDeliveryForm}
            notice={notice}
            failure={
              failure ? (
                <div className="mt-8">
                  <ErrorState
                    topRule={false}
                    title={strings.checkout.failed.title}
                    message={failureMessage(failure)}
                    traceId={failure.traceId}
                  />
                </div>
              ) : null
            }
            busy={busy}
            disabled={blocked || unconfirmed || busy}
            onEditDelivery={editDelivery}
          />
        )}
      </form>
    </Page>
  )
}

/** The status text already says what happened; the hint says what the user should do next. */
function failureMessage(error: AppError): string {
  const hint =
    error.status === 409
      ? strings.checkout.failed.stockHint
      : error.status === 401
        ? strings.checkout.failed.authHint
        : Object.keys(error.fieldErrors).length > 0
          ? strings.checkout.failed.formHint
          : null

  return hint ? `${error.message} ${hint}` : error.message
}
