import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ProductImage } from '@/components/ui/ProductImage'
import { strings } from '@/lib/strings'

describe('ProductImage', () => {
  it('shows a placeholder and no img when there is no URL', () => {
    render(<ProductImage alt="Écharde, Maison Zoria" />)

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText(strings.catalogue.noImage)).toBeInTheDocument()
  })

  it('keeps the space reserved while loading and fades the picture in', () => {
    render(<ProductImage src="https://cdn.example/1.jpg" alt="Écharde, Maison Zoria" ratio="portrait" />)

    const image = screen.getByRole('img', { name: 'Écharde, Maison Zoria' })
    expect(image).toHaveClass('opacity-0')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image.closest('div')).toHaveClass('aspect-3/4')

    fireEvent.load(image)
    expect(image).toHaveClass('opacity-100')
  })

  it('switches to the placeholder when the browser fails to load it', () => {
    render(<ProductImage src="https://cdn.example/broken.jpg" alt="Écharde" />)

    fireEvent.error(screen.getByRole('img', { name: 'Écharde' }))

    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText(strings.catalogue.noImage)).toBeInTheDocument()
  })
})
