import { Link } from 'react-router'
import { Page } from '@/components/layout/Page'
import { strings } from '@/lib/strings'

export function NotFoundPage() {
  return (
    <Page>
      <h1 className="text-3xl">{strings.pages.notFound.title}</h1>
      <p className="mt-3 text-muted">{strings.pages.notFound.note}</p>

      <Link
        to="/catalogue"
        className="mt-8 inline-flex min-h-11 items-center text-sm text-accent underline underline-offset-4"
      >
        {strings.pages.notFound.toCatalogue}
      </Link>
    </Page>
  )
}
