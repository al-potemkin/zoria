import type { ComponentPropsWithoutRef } from 'react'
import { buttonClass, type ButtonVariant } from '@/components/ui/button-styles'

type ButtonProps = ComponentPropsWithoutRef<'button'> & {
  variant?: ButtonVariant
}

/** One button for the whole app — the variants live in `buttonStyles.ts`. */
export function Button({ variant = 'primary', type = 'button', className = '', ...rest }: ButtonProps) {
  return <button type={type} className={buttonClass(variant, className)} {...rest} />
}
