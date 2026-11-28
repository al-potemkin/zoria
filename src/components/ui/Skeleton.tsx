import type { ComponentPropsWithoutRef } from 'react'

/**
 * Loading placeholder. Give it the size of the content that is coming so nothing jumps
 * when the data arrives (requirements §2, "States").
 */
export function Skeleton({ className = '', ...rest }: ComponentPropsWithoutRef<'span'>) {
  return (
    <span
      aria-hidden="true"
      data-testid="skeleton"
      className={`block animate-pulse rounded-sm bg-cream ${className}`}
      {...rest}
    />
  )
}
