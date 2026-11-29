import { accountDeletion, lastUpdated, BACK_SIGN_IN } from '@climb/core'

import { LOGIN } from '@/api/client'
import { Markdown } from '@/components/Markdown'
import { PageHeader } from '@/components/PageHeader'

const DELETION = accountDeletion()

export function DeletionPage() {
  return (
    <article className="space-y-section">
      <PageHeader
        back={{ to: LOGIN, label: BACK_SIGN_IN }}
        title={DELETION.title}
        note={DELETION.updated && lastUpdated(DELETION.updated)}
      />
      <Markdown>{DELETION.body}</Markdown>
    </article>
  )
}
