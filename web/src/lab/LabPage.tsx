import { LAB, OF } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { WorkspaceFrame } from '@/components/CodingWorkspace'
import { Loaded } from '@/components/Loaded'
import { Workspace } from '@/lab/Workspace'
import { NotFoundPage } from '@/pages/NotFoundPage'

// the lab with its latest request, so the values are there as it opens
async function opened(signal: AbortSignal) {
  const { data: lab, error } = await api.GET('/api/lab', { signal })
  if (!lab) return { error }
  const { data: latest, error: unread } = await api.GET('/api/labs/{lab_id}/requests/latest', {
    params: { path: { lab_id: lab.id } },
    signal,
  })
  return latest === undefined ? { error: unread } : { data: { lab, latest } }
}

// `web-app/pages/lab/README.md`. The editor waits for the API's answer, so a
// session the API refuses never sees one
export function LabPage() {
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const lab = useLoaded(opened, 'lab')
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
        <Workspace key={state.data.lab.id} lab={state.data.lab} opened={state.data.latest} />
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
