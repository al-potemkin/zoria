import type { UseFormReturn } from 'react-hook-form'
import { Input } from '@/components/ui/Input'
import type { DeliveryForm } from '@/features/checkout/schema'
import { strings } from '@/lib/strings'

type DeliveryFieldsProps = {
  form: UseFormReturn<DeliveryForm>
  /** The request is in flight: the values that produced it must not change under the user's hands. */
  busy?: boolean
}

/**
 * The four fields of the delivery contract, and nothing else — no postal code, no prices
 * (requirements §1). `autoComplete` names are the browser's, so a returning customer fills
 * this by gesture; validation still runs on submit because the browser data is not trusted.
 */
/**
 * The four fields of the delivery contract, and nothing else — no postal code, no prices
 * (requirements §1). `autoComplete` names are the browser's, so a returning customer fills
 * this by gesture; validation still runs on submit because the browser data is not trusted.
 *
 * The phone carries its format as a **placeholder** rather than as a hint under the field
 * (owner request): an example inside the box is shorter than a sentence under it, it leaves the
 * moment the customer starts typing, and it can never be copied as if it were the number. A
 * wrong or missing number still says so in its own voice — the field error below.
 */
export function DeliveryFields({ form, busy = false }: DeliveryFieldsProps) {
  const {
    register,
    formState: { errors },
  } = form

  const field = { disabled: busy }

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Input
        label={strings.checkout.fields.recipientName}
        error={errors.recipientName?.message}
        autoComplete="name"
        {...field}
        {...register('recipientName')}
      />
      <Input
        label={strings.checkout.fields.recipientPhone}
        placeholder={strings.checkout.placeholders.recipientPhone}
        error={errors.recipientPhone?.message}
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        {...field}
        {...register('recipientPhone')}
      />
      <Input
        label={strings.checkout.fields.city}
        error={errors.city?.message}
        autoComplete="address-level2"
        {...field}
        {...register('city')}
      />
      <Input
        label={strings.checkout.fields.address}
        error={errors.address?.message}
        autoComplete="street-address"
        className="sm:col-span-2"
        {...field}
        {...register('address')}
      />
    </div>
  )
}
