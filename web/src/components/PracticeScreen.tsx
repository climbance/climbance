import type { ReactNode } from 'react'

import { WorkspaceHeader } from '@/components/CodingWorkspace'
import { usePracticeScreen } from '@/lib/practice'

// a test's or a queue's question screen: the bar a problem's page opens on,
// over one reading column. `web-app/design-system.md`
export function PracticeScreen({
  navigation,
  title,
  status,
  actions,
  children,
}: {
  navigation?: ReactNode
  title?: string
  status?: ReactNode
  actions?: ReactNode
  children: ReactNode
}) {
  usePracticeScreen()
  return (
    <>
      <WorkspaceHeader practice navigation={navigation} title={title} status={status} actions={actions} />
      <div className="mx-auto w-full max-w-3xl space-y-stack px-gutter py-8">{children}</div>
    </>
  )
}
