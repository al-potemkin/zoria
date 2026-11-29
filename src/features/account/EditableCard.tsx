import { useId } from 'react'
import type { FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Skeleton } from '@/components/ui/Skeleton'
import { strings } from '@/lib/strings'

/** One editable field of a card. `key` is the name the request body uses. */
export type CardField<F extends string> = {
  key: F
  label: string
  type?: 'text' | 'email' | 'tel'
  autoComplete?: string
  hint?: string
  error?: string
}

/** One line of the same card while it is being read. */
export type CardRow = { label: string; value: string }

type EditableCardProps<F extends string> = {
  title: string
  rows: CardRow[]
  fields: CardField<F>[]
  draft: Record<F, string>
  onDraft: (key: F, value: string) => void
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onSubmit: () => void
  isSaving: boolean
  /** Message from `AppError` after a failed save; the fields carry their own messages. */
  error: string | null
  /** True while the freshly saved values are what the screen shows. */
  saved: boolean
  /** Replaces the rows when there is nothing to show yet. */
  empty?: { message: string }
  isLoading?: boolean
}

/**
 * One card of the cabinet — profile or address — in both of its states. Reading is a definition
 * list, because every value is optional and «Не указано» is a value like any other; editing is a
 * form of the same fields. Kept generic over the field names so both cards share the affordances
 * (focus, live announcements, the saving label, the error line) instead of each inventing them.
 */
export function EditableCard<F extends string>({
  title,
  rows,
  fields,
  draft,
  onDraft,
  editing,
  onEdit,
  onCancel,
  onSubmit,
  isSaving,
  error,
  saved,
  empty,
  isLoading = false,
}: EditableCardProps<F>) {
  const headingId = useId()

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    // `noValidate` on the form: the messages the customer reads are the Russian ones, chosen by
    // the app and by the gateway — not the browser's localised bubbles.
    onSubmit()
  }

  return (
    <section aria-labelledby={headingId} className="pt-8">
      {/* `min-h-11` is what the buttons used to give this row: with the «Изменить» control gone
          in the edit state, a row sized by the heading alone is 9 px shorter and the whole card
          — and every card under it — rises the moment the form opens (owner request: the
          interface jumped). The row keeps its height in both states, so the heading stays put. */}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id={headingId} className="text-2xl">
          {title}
        </h2>

        {!editing && !isLoading ? (
          <Button variant="bare" className="px-2" onClick={onEdit}>
            {strings.account.edit}
          </Button>
        ) : null}
      </div>

      {isLoading ? (
        <div className="mt-4 flex flex-col gap-3">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
        </div>
      ) : null}

      {!editing && !isLoading && empty ? (
        <div className="content-in mt-3">
          <p className="text-ink">{empty.message}</p>
        </div>
      ) : null}

      {/* `hidden` rather than unmounting: a customer who saves and reads the card again finds
          the same DOM they left, and the announced value is the one on screen. */}
      {/* `.content-in` on the three things this card swaps between (owner request): the saved
          values arriving after the read, and the form opening over them. Nothing here moves —
          the card sits among others on one page, and a block that rises while its neighbours
          do not would read as a glitch. */}
      {!editing && !isLoading && !empty ? (
        <dl className="content-in mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label} className="flex flex-col gap-0.5">
              {/* Same label skin as the field names in the form (owner request): «Индекс» read
                  and «Индекс» typed are one thing. */}
              <dt className="text-xs uppercase tracking-[0.2em] text-muted">{row.label}</dt>
              <dd className={row.value ? 'text-base' : 'text-base text-muted'}>
                {row.value || strings.common.notSpecified}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {editing ? (
        <form className="content-in mt-4 flex flex-col gap-4" noValidate onSubmit={submit}>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <Input
                key={field.key}
                id={`${headingId}-${field.key}`}
                name={field.key}
                label={field.label}
                type={field.type ?? 'text'}
                autoComplete={field.autoComplete}
                hint={field.hint}
                error={field.error}
                value={draft[field.key] ?? ''}
                onChange={(event) => onDraft(field.key, event.target.value)}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={isSaving}>
              {isSaving ? strings.account.saving : strings.account.save}
            </Button>
            <Button variant="secondary" disabled={isSaving} onClick={onCancel}>
              {strings.account.cancelEdit}
            </Button>
          </div>

          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </form>
      ) : null}

      {/* `role="status"` is the polite live region: a save changes one value on the screen and
          nothing else moves, so without it the customer has only a number that silently became
          another. It is empty (and therefore silent) until a save has actually landed.

          The line is **reserved** in the read state — `min-h-[1.3125rem]` is exactly
          `text-sm`'s line-height (0.875rem × 1.5) — because a sentence that arrived from nothing
          used to push the rest of the page down for four seconds and then take it back: two
          jumps around every save (owner request). */}
      <p
        role="status"
        className={editing ? 'sr-only' : 'mt-3 min-h-[1.3125rem] text-sm text-muted'}
      >
        {saved && !editing ? strings.account.saved : ''}
      </p>
    </section>
  )
}
