/**
 * The classes behind every `Button`, in their own module so a real link (`<Link to=…>` from
 * React Router) can look exactly like a button: navigation stays a link (F1 decision), the
 * styling stays in one place, and the component file exports components only.
 *
 * `primary` is the accent fill (ivory text, 5.6:1), `secondary` is a hairline outline,
 * `ghost` is plain text, `bare` is a text action that lives in a row of links (header). The
 * 44 px minimum height covers touch targets.
 *
 * Horizontal padding belongs to the **variant**, never to the base string: Tailwind resolves
 * two utilities for the same property by the order they were generated in, not by the order
 * they are written in a `className`, so a `px-5` in the base silently beats a caller's
 * `px-1`. A caller may still pass a *larger* `px-*` (or a `md:px-*`), and `bare` exists for
 * the case a smaller one cannot express — a text action whose spacing is owned by the row's
 * `gap` alone.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'bare'

const variants: Record<ButtonVariant, string> = {
  primary: 'px-5 bg-accent text-ivory hover:bg-accent-hover',
  secondary: 'px-5 border border-sand bg-transparent text-ink hover:bg-cream',
  ghost: 'px-5 text-accent underline-offset-4 hover:underline',
  /** 8 px keeps a short word («Войти») at a 44 px touch target without a visible box. */
  bare: 'px-2 text-accent',
}

export function buttonClass(variant: ButtonVariant = 'primary', className = ''): string {
  return `inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-sm text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`
}
