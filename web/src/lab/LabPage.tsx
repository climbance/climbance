import { LAB, OF } from '@climb/core'
import { Code2 } from 'lucide-react'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { CodeEditor } from '@/components/CodeEditor'
import { WorkspaceFrame, WorkspacePane } from '@/components/CodingWorkspace'
import { Loaded } from '@/components/Loaded'
import { draftOf, keepDraft } from '@/lab/draft'
import { NotFoundPage } from '@/pages/NotFoundPage'

// `web-app/pages/lab/README.md`. The editor waits for the API's answer, so a
// session the API refuses never sees one
export function LabPage() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const starter = useLoaded((signal) => api.GET('/api/lab/starter', { signal }), 'lab')
  if (me.data && !me.data.features.includes('lab'))
    return (
      <div className="p-gutter">
        <NotFoundPage />
      </div>
    )
  const state = me.data ? starter : { retry: me.retry, error: me.error, data: undefined }

  return (
    <WorkspaceFrame title={LAB}>
      <div className="min-h-0 flex-1 px-4 pb-4">
        <Loaded of={OF.lab} state={state} blankWhen={() => false}>
          {({ code }) => (
            <WorkspacePane label="worker.py" icon={<Code2 />} flush>
              <CodeEditor
                initial={() => draftOf() ?? code}
                onChange={keepDraft}
                onSubmit={() => {}}
              />
            </WorkspacePane>
          )}
        </Loaded>
      </div>
    </WorkspaceFrame>
  )
}
