import { BACK_BOARD, NOT_FOUND, NOT_FOUND_NOTE } from '@climb/core'

import { PageHeader } from '@/components/PageHeader'

export function NotFoundPage() {
  return <PageHeader back={{ to: '/algorithms', label: BACK_BOARD }} title={NOT_FOUND} note={NOT_FOUND_NOTE} />
}
