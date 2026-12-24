import { LAB, OF } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { WorkspaceFrame } from '@/components/CodingWorkspace'
import { Loaded } from '@/components/Loaded'
import { heard, type Codes } from '@/lab/answered'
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
  if (latest === undefined) return { error: unread }
  const starter: Codes = {}
  // each function's first revision, which nothing needs once a request ran
  for (const { name } of latest ? [] : lab.workers) {
    const { data, error: unlisted } = await api.GET('/api/labs/{lab_id}/workers/{name}/revisions', {
      params: { path: { lab_id: lab.id, name } },
      signal,
    })
    if (!data) return { error: unlisted }
    if (data.length > 0) starter[name] = data[0].code
  }
  return { data: { lab, latest: latest && heard(latest), starter } }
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
        <Workspace key={state.data.lab.id} lab={state.data.lab} opened={state.data.latest} starter={state.data.starter} />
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
