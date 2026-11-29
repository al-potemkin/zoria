import { useMemo } from 'react'
import { EditableCard, type CardField } from '@/features/account/EditableCard'
import {
  emptyAddress,
  toAddressForm,
  type AddressForm,
  type CabinetView,
} from '@/features/account/mappers'
import { useSaveAddress } from '@/features/account/queries'
import { useEditForm, useSavedFlash } from '@/features/account/useEditForm'
import { toAppError } from '@/lib/errors'
import { strings } from '@/lib/strings'

type Field = keyof AddressForm

const fields: CardField<Field>[] = [
  { key: 'city', label: strings.account.fields.city, autoComplete: 'address-level2' },
  { key: 'addressLine', label: strings.account.fields.addressLine, autoComplete: 'street-address' },
  { key: 'postalCode', label: strings.account.fields.postalCode, autoComplete: 'postal-code' },
]

/**
 * The saved delivery address. One write endpoint, no delete: the card can only **change** the
 * address, never throw it away — «Очистить адрес» was removed on 2026-11-29 by the owner, so the
 * contract question about clearing (Q21 in `docs/progress.md`) has no UI any more. Nothing is
 * required and a half-filled address is allowed, so the card re-reads the profile after every
 * save and shows what the backend kept.
 */
export function AddressCard({
  cabinet,
  isLoading,
}: {
  cabinet: CabinetView | undefined
  isLoading: boolean
}) {
  const address = cabinet?.address ?? emptyAddress

  const savedDraft = useMemo(() => toAddressForm(address), [address])
  const form = useEditForm<Field>(savedDraft)
  const flash = useSavedFlash()
  const save = useSaveAddress()

  function edit(): void {
    save.reset()
    form.open()
  }

  function cancel(): void {
    save.reset()
    form.close()
  }

  // No client-side rules here: nothing in an address is required, a half-filled one is the
  // customer's business, and the gateway answers `400 errors[]` for anything it rejects.
  function submit(): void {
    save.mutate(toAddressForm(form.draft), {
      onSuccess: () => {
        form.close()
        flash.start()
      },
    })
  }

  const appError = save.error ? toAppError(save.error) : null

  return (
    <EditableCard
      title={strings.account.address}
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
      empty={address.isEmpty ? { message: strings.account.addressEmptyHint } : undefined}
      rows={[
        { label: strings.account.fields.city, value: address.city },
        { label: strings.account.fields.addressLine, value: address.addressLine },
        { label: strings.account.fields.postalCode, value: address.postalCode },
      ]}
      fields={fields.map((field) => ({ ...field, error: appError?.fieldErrors[field.key] }))}
    />
  )
}
