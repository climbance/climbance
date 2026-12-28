import { OF, SECTION_AI_ENGINEERING, labTitle } from '@climb/core'
import { useParams } from 'react-router'

import { api, type OpenedLab } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { WorkspaceFrame } from '@/components/CodingWorkspace'
import { BackLink } from '@/components/BackLink'
import { Loaded } from '@/components/Loaded'
import { heard } from '@/lab/answered'
import type { Asked } from '@/lab/Goal'
import { Workspace } from '@/lab/Workspace'
import { AI_ENGINEERING } from '@/lib/features'
import { NotFoundPage } from '@/pages/NotFoundPage'

// the lab with its latest request and check, so the values are there as it opens
async function opened(id: string, signal: AbortSignal) {
  const { data: lab, error } = await api.GET('/api/labs/{lab_id}', { params: { path: { lab_id: id } }, signal })
  if (!lab) return { error }
  const asked = { params: { path: { lab_id: lab.id } }, signal }
  const [{ data: latest, error: unread }, { data: check, error: unchecked }] = await Promise.all([
    api.GET('/api/labs/{lab_id}/requests/latest', asked),
    api.GET('/api/labs/{lab_id}/checks/latest', asked),
  ])
  if (latest === undefined) return { error: unread }
  if (check === undefined) return { error: unchecked }
  return { data: { lab, latest: latest && heard(latest), check } }
}

// none in the open lab, or once the scenario is gone
const askedBy = (about: OpenedLab['about']): Asked | null =>
  about?.goal ? { ...about, goal: about.goal } : null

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
        <Workspace
          key={state.data.lab.id}
          lab={state.data.lab}
          asked={askedBy(state.data.lab.about)}
          opened={state.data.latest}
          checked={state.data.check}
        />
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
