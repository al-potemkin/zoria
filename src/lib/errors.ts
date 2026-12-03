import { strings } from '@/lib/strings'

/**
 * One error model for the whole app (AGENTS.md §6).
 *
 * Every service and the gateway answer failures with the same `ApiProblem` body
 * (docs/backend/api-contracts.md). The API client turns any failed response — and any
 * network failure — into an `AppError`, so no component ever parses a raw body.
 *
 * What may reach the user: the Russian text chosen by HTTP status, the `errors[]`
 * messages mapped to form fields, and `traceId` as a short support code.
 * What never reaches the user: `title`, `detail`, `code`, `instance`, `source`,
 * `timestamp` and stack traces (the raw body is deliberately not kept on `AppError`).
 */

/** The unified error body. The spec marks every field optional, so none is assumed. */
export type ApiProblem = {
  title?: string
  status?: number
  detail?: string
  instance?: string
  code?: string
  timestamp?: string
  traceId?: string
  source?: string
  errors?: { field?: string; message?: string }[]
}

/** A `409` means different things per operation, so its text is chosen by the caller. */
/**
 * Which attempt a `409` is an answer to, so the panel can name the failure instead of shrugging.
 * The value is chosen by the **caller** (each api function knows what it asked for) — the backend's
 * `ApiProblem.code` is not needed for the text and is deliberately not read for it.
 */
export type ConflictOperation =
  | 'stock'
  | 'cancel'
  | 'return'
  | 'onHand'
  | 'ship'
  | 'returnConfirm'
  | 'returnReject'
  | 'productCreate'
  | 'productActivate'

/** Backend `errors[]` messages keyed by the field path the server sent (e.g. `delivery.city`). */
export type FieldErrors = Record<string, string>

export class AppError extends Error {
  /** HTTP status; `0` means the request never reached the gateway. */
  readonly status: number
  /** Only for `409`; decides the message. */
  readonly conflict?: ConflictOperation
  /** Only when the server sent `errors[]` entries with both `field` and `message`. */
  readonly fieldErrors: FieldErrors
  /** Gateway trace id, safe to show as a support code. */
  readonly traceId?: string

  constructor(init: {
    status: number
    message: string
    conflict?: ConflictOperation
    fieldErrors?: FieldErrors
    traceId?: string
  }) {
    super(init.message)
    this.name = 'AppError'
    this.status = init.status
    this.conflict = init.conflict
    this.fieldErrors = init.fieldErrors ?? {}
    this.traceId = init.traceId
  }
}

/** Status → Russian text. `409` is refined per operation below. */
const messageByStatus: Record<number, string> = {
  400: strings.errors.status[400],
  401: strings.errors.status[401],
  403: strings.errors.status[403],
  404: strings.errors.status[404],
  409: strings.errors.status[409],
  500: strings.errors.status[500],
}

const messageByConflict: Record<ConflictOperation, string> = {
  stock: strings.errors.conflict.stock,
  cancel: strings.errors.conflict.cancel,
  return: strings.errors.conflict.return,
  onHand: strings.errors.conflict.onHand,
  ship: strings.errors.conflict.ship,
  returnConfirm: strings.errors.conflict.returnConfirm,
  returnReject: strings.errors.conflict.returnReject,
  productCreate: strings.errors.conflict.productCreate,
  productActivate: strings.errors.conflict.productActivate,
}

/** Never invents a status: 5xx shares one text, everything else gets the fallback. */
export function messageForStatus(status: number, conflict?: ConflictOperation): string {
  if (status === 409 && conflict) return messageByConflict[conflict]
  if (status >= 500 && status <= 599) return messageByStatus[500]
  return messageByStatus[status] ?? strings.errors.unexpected
}

/**
 * Reads a `400` body's `errors[]` into form-field messages. Entries without a `field`
 * or a `message` are dropped — the status text still tells the user something is wrong.
 */
export function fieldErrorsFrom(problem: ApiProblem | null): FieldErrors {
  const fieldErrors: FieldErrors = {}
  for (const entry of problem?.errors ?? []) {
    if (entry.field && entry.message) fieldErrors[entry.field] = entry.message
  }
  return fieldErrors
}

/**
 * `body` is whatever the client could read: a parsed `ApiProblem`, or the raw text when
 * the gateway answered with something that is not JSON (an HTML error page, an empty
 * proxy timeout). Anything unexpected is ignored rather than trusted.
 */
export function normalizeError(
  status: number,
  body: unknown,
  context: { conflict?: ConflictOperation } = {},
): AppError {
  const problem = asApiProblem(body)
  return new AppError({
    status,
    message: messageForStatus(status, context.conflict),
    conflict: context.conflict,
    fieldErrors: fieldErrorsFrom(problem),
    traceId: typeof problem?.traceId === 'string' && problem.traceId !== '' ? problem.traceId : undefined,
  })
}

/** Network failures and anything thrown outside the gateway, normalized the same way. */
export function toAppError(cause: unknown): AppError {
  if (cause instanceof AppError) return cause
  return new AppError({ status: 0, message: strings.errors.network })
}

function asApiProblem(body: unknown): ApiProblem | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null
  return body as ApiProblem
}
