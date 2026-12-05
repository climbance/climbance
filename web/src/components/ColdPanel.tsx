import {
  COLD_PANEL_NOTE,
  COLD_START,
  COLD_TITLE,
  ratingLine,
  serveCold,
  sittingRefused,
} from '@climb/core'
import { useState } from 'react'
import { useNavigate } from 'react-router'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { ErrorLine } from '@/components/ErrorLine'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { DEVICE } from '@/knowledge/copy'

// one press, serving a cold sitting or returning to the one running: the
// engine answers a second serve with it, `web-app/pages/practice/cold/`
export function ColdPanel() {
  const navigate = useNavigate()
  const [serving, setServing] = useState(false)
  const [refused, setRefused] = useState<string | null>(null)
  // a refused read leaves the line out and the press working
  const rating = ratingLine(
    useLoaded((signal) => api.GET('/api/rating', { signal }), 'rating').data ?? null,
  )

  async function start() {
    setServing(true)
    setRefused(null)
    const served = await serveCold(api, DEVICE, () => performance.now())
    setServing(false)
    if (served.ok)
      void navigate(`/algorithms/cold/${encodeURIComponent(served.value.seated.sitting.id)}`)
    else setRefused(served.refused)
  }

  // drawn for the page's right column: the title, the note and the rating
  // stacked over a full-width press
  return (
    <Panel className="space-y-3">
      <p className="font-semibold">{COLD_TITLE}</p>
      <p className="text-meta text-muted-foreground">{COLD_PANEL_NOTE}</p>
      {rating && <p className="text-meta text-muted-foreground">{rating}</p>}
      <Button className="w-full" onClick={start} disabled={serving}>
        {COLD_START}
      </Button>
      {refused && <ErrorLine>{sittingRefused(refused)}</ErrorLine>}
    </Panel>
  )
}
