import { useParams } from 'react-router'
import { Page } from '@/components/layout/Page'
import { strings } from '@/lib/strings'

/** F8: order snapshot, status label, cancel / return, dev-only pay button. */
export function OrderPage() {
  const { id } = useParams()

  return (
    <Page>
      <h1 className="text-3xl">{strings.pages.order.title}</h1>
      <p className="mt-3 text-muted">
        {strings.pages.order.note}
        {id ? ` (${id})` : ''}
      </p>
    </Page>
  )
}
