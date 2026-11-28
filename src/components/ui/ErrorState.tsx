import { Button } from '@/components/ui/Button'
import { strings } from '@/lib/strings'

type ErrorStateProps = {
  /** Friendly Russian text chosen by the HTTP status (the table arrives with F2). */
  message: string
  title?: string
  /** Shown as a short support code the user can read out. Never a token or stack trace. */
  traceId?: string
  onRetry?: () => void
  /**
   * The hairline that separates the error from the content above it. On by default; a view
   * that already opens with its own rule (the catalogue toolbar) turns it off, otherwise the
   * two rules stack up as two parallel lines.
   */
  topRule?: boolean
}

/** The one error component for data-driven views: message, retry, support code. */
export function ErrorState({
  message,
  title = strings.states.errorTitle,
  traceId,
  onRetry,
  topRule = true,
}: ErrorStateProps) {
  return (
    <div role="alert" className={`max-w-prose ${topRule ? 'border-t border-sand pt-5' : ''}`}>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-muted">{message}</p>

      {onRetry ? (
        <Button variant="secondary" className="mt-5 px-4" onClick={onRetry}>
          {strings.common.retry}
        </Button>
      ) : null}

      {traceId ? (
        <p className="mt-4 text-xs text-muted">
          {strings.common.supportCode}: <span className="font-medium">{traceId}</span>
        </p>
      ) : null}
    </div>
  )
}
