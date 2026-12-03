import { strings } from '@/lib/strings'
import type { AppError } from '@/lib/errors'

/**
 * The message a management panel shows for a failed read or write.
 *
 * Almost always it is the text `lib/errors.ts` chose by HTTP status — the panels are not allowed
 * their own error model. One case is different, and it is the requirements' own sentence: in
 * this part of the app a `404` never means "wrong address", it means the row the manager is
 * looking at is gone or has not arrived yet, so the answer to it is «обновите список».
 */
export function adminErrorMessage(error: AppError): string {
  return error.status === 404 ? strings.admin.errors.notFound : error.message
}
