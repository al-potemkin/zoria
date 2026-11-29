import { z } from 'zod'
import { strings } from '@/lib/strings'

/**
 * The delivery contract (`#/$defs/DeliveryRequest` in order-service): four fields, all
 * required, phone `^\+380\d{9}$`. There is no postal code and no price — the backend owns
 * the total (AGENTS.md §7). Client-side rules mirror the contract exactly; nothing extra
 * is invented, so a value the server would accept is never blocked here.
 */
export const recipientPhonePattern = /^\+380\d{9}$/

const required = strings.checkout.errors.required

/** Declared outside the component so the RHF resolver can cache it (`valid-resolver-caching`). */
export const deliveryFormSchema = z.object({
  recipientName: z.string().trim().min(1, required),
  recipientPhone: z
    .string()
    .trim()
    .min(1, required)
    .regex(recipientPhonePattern, strings.checkout.errors.phone),
  city: z.string().trim().min(1, required),
  address: z.string().trim().min(1, required),
})

export type DeliveryForm = z.infer<typeof deliveryFormSchema>

export const emptyDeliveryForm: DeliveryForm = {
  recipientName: '',
  recipientPhone: '',
  city: '',
  address: '',
}
