import { useMemo, useState } from 'react'
import { EditableCard, type CardField } from '@/features/account/EditableCard'
import { emptyAddress, emptyProfile, type CabinetView } from '@/features/account/mappers'
import { useSaveProfile } from '@/features/account/queries'
import { useEditForm, useSavedFlash } from '@/features/account/useEditForm'
import { validateProfile, type ProfileFieldErrors } from '@/features/account/validators'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

type Field = keyof typeof emptyProfile

const fields: CardField<Field>[] = [
  { key: 'firstName', label: strings.account.fields.firstName, autoComplete: 'given-name' },
  { key: 'lastName', label: strings.account.fields.lastName, autoComplete: 'family-name' },
  { key: 'email', label: strings.account.fields.email, type: 'email', autoComplete: 'email' },
  {
    key: 'phone',
    label: strings.account.fields.phone,
    type: 'tel',
    autoComplete: 'tel',
    hint: strings.account.phoneHint,
  },
]

/**
 * The customer's own name, email and phone (`GET /api/users/me`). Saving sends the complete
 * object — with the address carried through unchanged — because `PUT /api/users/me` replaces the
 * profile (AGENTS.md §7). Nothing here is required: a profile with empty fields is a normal
 * first visit, and `400 errors[]` from the gateway is shown under the field it names.
 */
export function ProfileCard({
  cabinet,
  isLoading,
}: {
  cabinet: CabinetView | undefined
  isLoading: boolean
}) {
  const profile = cabinet?.profile ?? emptyProfile
  const address = cabinet?.address ?? emptyAddress

  const savedDraft = useMemo(
    () => ({
      firstName: profile.firstName,
      lastName: profile.lastName,
      email: profile.email,
      phone: profile.phone,
    }),
    [profile],
  )

  const form = useEditForm<Field>(savedDraft)
  const flash = useSavedFlash()
  const [clientErrors, setClientErrors] = useState<ProfileFieldErrors>({})
  const save = useSaveProfile()

  function edit(): void {
    setClientErrors({})
    save.reset()
    form.open()
  }

  function cancel(): void {
    setClientErrors({})
    save.reset()
    form.close()
  }

  function submit(): void {
    const errors = validateProfile(form.draft)
    setClientErrors(errors)
    if (Object.keys(errors).length > 0) return

    save.mutate(
      { profile: form.draft, address },
      {
        onSuccess: () => {
          form.close()
          flash.start()
        },
      },
    )
  }

  const appError = save.error ? toAppError(save.error) : null
  const errorFor = (key: Field): string | undefined =>
    clientErrors[key] ?? appError?.fieldErrors[key]

  return (
    <EditableCard
      title={strings.account.profile}
      isLoading={isLoading}
      editing={form.editing}
      draft={form.draft}
      onDraft={form.set}
      onEdit={edit}
      onCancel={cancel}
      onSubmit={submit}
      isSaving={save.isPending}
      error={appError?.message ?? null}
      saved={flash.shown}
      rows={[
        { label: strings.account.fields.firstName, value: profile.firstName },
        { label: strings.account.fields.lastName, value: profile.lastName },
        { label: strings.account.fields.email, value: profile.email },
        { label: strings.account.fields.phone, value: profile.phone },
      ]}
      fields={fields.map((field) => ({ ...field, error: errorFor(field.key) }))}
    />
  )
}
