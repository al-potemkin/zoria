import { AppError, normalizeError, toAppError, type ConflictOperation } from '@/lib/errors'

/**
 * The only place the browser talks to the network (AGENTS.md §6).
 *
 * - Talks to the API Gateway only: the base URL comes from `VITE_API_BASE_URL` and is
 *   empty in dev, where the Vite `/api` proxy keeps everything on one origin.
 * - Attaches `Authorization: Bearer` only when a token source is wired in (F6) and it
 *   reports a signed-in user. Public catalogue calls work anonymously.
 * - Turns every failed response into an `AppError`; components never see a raw body.
 */

/** Injected by the auth provider (F6). The client never stores or logs the token. */
export type TokenSource = {
  /** A valid access token, or `null` when nobody is signed in. */
  get(): Promise<string | null>
  /** Force a refresh; resolves to the new token, or `null` when it cannot. */
  refresh(): Promise<string | null>
}

let tokenSource: TokenSource | null = null

export function setTokenSource(source: TokenSource | null): void {
  tokenSource = source
}

/** Read for tests and for the dev proxy; kept a function so env stubs take effect. */
function gatewayBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '')
}

export type QueryValue = string | number | boolean | Array<string | number> | null | undefined

export type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** Arrays are sent repeated (`brand=A&brand=B`), as the gateway expects. */
  query?: Record<string, QueryValue>
  body?: unknown
  headers?: Record<string, string>
  signal?: AbortSignal
  /** Which operation a `409` belongs to, so the message can be specific. */
  conflict?: ConflictOperation
}

/** Gateway path → URL. The customer app only ever calls `/api/**` on the gateway. */
export function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  if (!path.startsWith('/api/')) {
    // Keeps `/internal/**`, service hosts and anything undocumented out of the browser.
    throw new Error(`Not a gateway API path, refusing to call it from the browser: ${path}`)
  }

  const url = new URL(`${gatewayBaseUrl()}${path}`, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value === null || value === undefined) continue
    for (const item of Array.isArray(value) ? value : [value]) {
      url.searchParams.append(key, String(item))
    }
  }

  // With an empty base URL the request stays same-origin, which is what the dev proxy wants.
  return gatewayBaseUrl() ? url.toString() : `${url.pathname}${url.search}`
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const url = buildUrl(path, options.query)
  const method = options.method ?? 'GET'

  try {
    const token = await tokenSource?.get()
    const first = await send(url, method, options, token)

    // A token that expired between requests: refresh once, retry once, then surface the 401.
    if (first.status === 401 && token && tokenSource) {
      const refreshed = await tokenSource.refresh()
      if (refreshed) return unwrap<T>(await send(url, method, options, refreshed), options)
    }

    return unwrap<T>(first, options)
  } catch (error) {
    if (isAbort(error)) throw error
    if (error instanceof AppError) throw error
    throw toAppError(error)
  }
}

type ApiResult = { status: number; payload: unknown }

async function send(
  url: string,
  method: string,
  options: ApiRequestOptions,
  token: string | null | undefined,
): Promise<ApiResult> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  const response = await fetch(url, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  })

  return { status: response.status, payload: await readPayload(response) }
}

function unwrap<T>(result: ApiResult, options: ApiRequestOptions): T {
  if (result.status >= 400) {
    throw normalizeError(result.status, result.payload, { conflict: options.conflict })
  }
  return result.payload as T
}

/**
 * The specs declare the response media type as any, so bodies are parsed as JSON
 * whatever the content type says. An empty body (e.g. `204`) becomes `undefined`; a body
 * that is not JSON stays a string so `normalizeError` can still tell the user something
 * is wrong.
 */
async function readPayload(response: Response): Promise<unknown> {
  const text = await response.text()
  if (text.trim() === '') return undefined
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}
