import { useMemo, useState } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Button } from '@/components/ui/Button'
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
 * The saved delivery address. One write endpoint, no delete: clearing sends an empty
 * `AddressRequest` and then re-reads the profile, so the card shows the address the backend
 * kept — including the case where it kept the old one (question Q21 in `docs/progress.md`).
 * Nothing is required and a half-filled address is allowed.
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
  const [clearing, setClearing] = useState(false)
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

  /**
   * «Очистить адрес» is a write like any other, so it is confirmed before it goes out. If it
   * fails the dialog stays open with the message — an action that did not happen must not look
   * like one that did (same rule as cancel and return on the order page).
   */
  function clear(): void {
    save.reset()
    save.mutate(
      {},
      {
        onSuccess: () => {
          setClearing(false)
          flash.start()
        },
      },
    )
  }

  const appError = save.error ? toAppError(save.error) : null

  return (
    <>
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
        empty={
          address.isEmpty
            ? { message: strings.account.addressEmpty, hint: strings.account.addressEmptyHint }
            : undefined
        }
        aside={
          address.isEmpty ? undefined : (
            <Button variant="bare" className="px-2" onClick={() => setClearing(true)}>
              {strings.account.clearAddress}
            </Button>
          )
        }
        rows={[
          { label: strings.account.fields.city, value: address.city },
          { label: strings.account.fields.addressLine, value: address.addressLine },
          { label: strings.account.fields.postalCode, value: address.postalCode },
        ]}
        fields={fields.map((field) => ({ ...field, error: appError?.fieldErrors[field.key] }))}
      />

      {clearing ? (
        <ConfirmDialog
          title={strings.account.clearAddressTitle}
          hint={strings.account.clearAddressHint}
          confirmLabel={strings.account.clearAddress}
          busy={save.isPending}
          error={appError?.message ?? null}
          onConfirm={clear}
          onClose={() => {
            setClearing(false)
            save.reset()
          }}
        />
      ) : null}
    </>
  )
}
