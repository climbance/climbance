import { OF, SECTION_AI_ENGINEERING, labTitle } from '@climb/core'
import { useParams } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { WorkspaceFrame } from '@/components/CodingWorkspace'
import { BackLink } from '@/components/BackLink'
import { Loaded } from '@/components/Loaded'
import { heard, type Codes } from '@/lab/answered'
import { Workspace } from '@/lab/Workspace'
import { AI_ENGINEERING } from '@/lib/features'
import { NotFoundPage } from '@/pages/NotFoundPage'

// the lab with its latest request, so the values are there as it opens
async function opened(id: string, signal: AbortSignal) {
  const { data: lab, error } = await api.GET('/api/labs/{lab_id}', { params: { path: { lab_id: id } }, signal })
  if (!lab) return { error }
  const { data: latest, error: unread } = await api.GET('/api/labs/{lab_id}/requests/latest', {
    params: { path: { lab_id: lab.id } },
    signal,
  })
  if (latest === undefined) return { error: unread }
  const starter: Codes = {}
  // each function's first revision, which nothing needs once a request ran
  for (const { id: worker } of latest ? [] : lab.workers) {
    const { data, error: unlisted } = await api.GET('/api/labs/{lab_id}/workers/{part_id}/revisions', {
      params: { path: { lab_id: lab.id, part_id: worker } },
      signal,
    })
    if (!data) return { error: unlisted }
    if (data.length > 0) starter[worker] = data[0].code
  }
  return { data: { lab, latest: latest && heard(latest), starter } }
}

type Opened = NonNullable<Awaited<ReturnType<typeof opened>>['data']>

// `web-app/pages/lab/README.md`. The editor waits for the API's answer, so a
// session the API refuses never sees one
export function LabPage() {
  const { labId = '' } = useParams()
  const me = useLoaded((signal) => api.GET('/api/me', { signal }), 'me')
  const lab = useLoaded<Opened>((signal) => opened(labId, signal), `lab ${labId}`)
  if (me.data && !me.data.features.includes('lab'))
    return (
      <div className="p-gutter">
        <NotFoundPage />
      </div>
    )
  const state = me.data ? lab : { retry: me.retry, error: me.error, data: undefined }

  return (
    <WorkspaceFrame
      navigation={<BackLink to={AI_ENGINEERING} label={SECTION_AI_ENGINEERING} />}
      title={labTitle(state.data?.lab.about)}
    >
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
