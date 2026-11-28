import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { ProductTile } from '@/features/catalogue/ProductTile'
import type { CatalogueTile } from '@/features/catalogue/mappers'
import { formatPrice } from '@/lib/format'
import { strings } from '@/lib/strings'
import { textIs } from '@/test/queries'

const tile: CatalogueTile = {
  id: 'p-1',
  name: 'Écharde',
  brand: 'Maison Zoria',
  image: 'https://cdn.example/1.jpg',
  fromPrice: 3200,
  volumes: [30, 50, 100],
  inStock: true,
}

const renderTile = (value: CatalogueTile) =>
  render(
    <MemoryRouter>
      <ProductTile tile={value} />
    </MemoryRouter>,
  )

describe('ProductTile', () => {
  it('is one link to the product page', () => {
    renderTile(tile)

    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })

  it('shows brand, name, volumes and the «от» price from the backend', () => {
    renderTile(tile)

    expect(screen.getByText('Maison Zoria')).toBeInTheDocument()
    expect(screen.getByText('Écharde')).toBeInTheDocument()
    expect(screen.getByText(textIs(`30 · 50 · 100 ${strings.catalogue.ml}`))).toBeInTheDocument()
    expect(screen.getByText(textIs(`${strings.catalogue.fromPrice} ${formatPrice(3200)}`))).toBeInTheDocument()
  })

  it('marks an out-of-stock product but keeps it a working link', () => {
    renderTile({ ...tile, inStock: false })

    expect(screen.getByText(strings.catalogue.inStockPlate)).toBeInTheDocument()
    expect(screen.getByRole('link')).toHaveAttribute('href', '/products/p-1')
  })

  it('renders no price line and no volume line when the backend sent neither', () => {
    renderTile({ ...tile, fromPrice: undefined, volumes: [] })

    expect(screen.queryByText(new RegExp(strings.catalogue.fromPrice))).not.toBeInTheDocument()
    expect(screen.queryByText(new RegExp(strings.catalogue.ml))).not.toBeInTheDocument()
    expect(screen.getByText('Écharde')).toBeInTheDocument()
  })

  it('alt text carries the product name and the brand', () => {
    renderTile(tile)

    expect(screen.getByRole('img')).toHaveAccessibleName('Écharde, Maison Zoria')
  })
})
