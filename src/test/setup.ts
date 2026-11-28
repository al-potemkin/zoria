import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest runs without globals, so React Testing Library cannot register its own
// auto-cleanup. Unmount between tests or the DOM accumulates and queries go ambiguous.
afterEach(cleanup)
