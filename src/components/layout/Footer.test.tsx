import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { Footer } from '@/components/layout/Footer'
import { strings } from '@/lib/strings'

/**
 * The footer used to repeat the header — navigation, tagline, a slogan. Everything it kept
 * is now one centred line: the brand and the year. A link appearing here again would put a
 * second copy of the header navigation on every page.
 */
describe('Footer', () => {
  const footer = () => screen.getByRole('contentinfo')

  it('is the brand and the current year, and nothing else', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    const year = String(new Date().getFullYear())
    expect(footer()).toHaveTextContent(`${strings.brand.name} · ${year}`)
    expect(footer().textContent).toBe(`${strings.brand.name} · ${year}`)
  })

  it('carries no navigation and no tagline', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    expect(screen.queryByRole('navigation')).toBeNull()
    expect(footer()).not.toHaveTextContent(strings.brand.tagline)
    expect(footer()).not.toHaveTextContent(strings.nav.cart)
  })

  it('is centred', () => {
    render(
      <MemoryRouter>
        <Footer />
      </MemoryRouter>,
    )

    const line = footer().querySelector('p')
    expect(line?.className).toContain('justify-center')
  })
})
