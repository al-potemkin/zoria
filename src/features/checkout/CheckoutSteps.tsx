import { strings } from '@/lib/strings'

export type CheckoutStep = 'form' | 'confirm'

/**
 * «Состав → Доставка → Подтверждение» (requirements §1). The first screen carries both the
 * composition and the delivery form, so it marks the composition as read and the delivery as
 * the step in progress; the second screen leaves only the confirmation open.
 */
export function CheckoutSteps({ step }: { step: CheckoutStep }) {
  const labels = [strings.checkout.stepCart, strings.checkout.stepDelivery, strings.checkout.stepConfirm]
  const done = step === 'form' ? 1 : 2

  return (
    <nav aria-label={strings.checkout.stepsLabel}>
      <ol className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs uppercase tracking-[0.2em] text-muted">
        {labels.map((label, index) => (
          <li key={label} className="flex items-center gap-3">
            {index > 0 ? (
              <span aria-hidden="true" className="text-sand">
                →
              </span>
            ) : null}
            <span
              aria-current={index === done ? 'step' : undefined}
              className={index === done ? 'text-ink' : index < done ? undefined : 'opacity-50'}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  )
}
