import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

/**
 * Debug config only: the real app is served by `vite.config.ts` at the project root. This one
 * exists to look at protected screens in a browser while the stub IdP of Q19 still refuses the
 * callback, by replacing the Keycloak session with a fake that says "signed-in manager".
 *
 * `npm run dev` / `build` / `test` / `e2e` never read this file.
 */
const src = fileURLToPath(new URL('../src', import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: [
      {
        find: '@/lib/auth/keycloak',
        replacement: fileURLToPath(new URL('./auth-debug/fake-session.ts', import.meta.url)),
      },
      { find: '@', replacement: src },
    ],
  },
  server: { port: 5199, strictPort: true },
  build: { outDir: fileURLToPath(new URL('./dist-debug', import.meta.url)) },
})
