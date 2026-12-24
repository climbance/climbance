import { LAB, OF } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { WorkspaceFrame } from '@/components/CodingWorkspace'
import { Loaded } from '@/components/Loaded'
import { Workspace } from '@/lab/Workspace'
import { NotFoundPage } from '@/pages/NotFoundPage'

// `web-app/pages/lab/README.md`. The editor waits for the API's answer, so a
// session the API refuses never sees one
export function LabPage() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const lab = useLoaded((signal) => api.GET('/api/lab', { signal }), 'lab')
  if (me.data && !me.data.features.includes('lab'))
    return (
      <div className="p-gutter">
        <NotFoundPage />
      </div>
    )
  const state = me.data ? lab : { retry: me.retry, error: me.error, data: undefined }

  return (
    <WorkspaceFrame title={LAB}>
      {state.data ? (
        <Workspace key={state.data.id} lab={state.data} />
      ) : (
        <div className="px-4">
          <Loaded of={OF.lab} state={state}>
            {() => null}
          </Loaded>
        </div>
      )}
    </WorkspaceFrame>
  )
}
