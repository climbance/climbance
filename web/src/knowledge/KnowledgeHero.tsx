import { Link, useNavigate } from 'react-router'
import { LOADING, newRecord, studyHero } from '@climb/core'

import { Hero } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import type { Picked } from '@/knowledge/studyNext'

// the overview's one act: what Continue serves first, as `web-app/pages/knowledge/home/` gives
export function KnowledgeHero({ picked }: { picked: Picked | null }) {
  const k = useKnowledge()
  const navigate = useNavigate()
  const { acted, newPerDay } = useLearner()
  if (!picked) {
    return (
      <Hero label={LOADING} title={LOADING} note={LOADING} held={LOADING}>
        <Button size="hero" tabIndex={-1}>
          {LOADING}
        </Button>
      </Hero>
    )
  }
  const hero = studyHero(picked.pick, { acted, perDay: newPerDay, now: picked.at })

  async function raise() {
    await k.add('raise', newRecord.raise())
    navigate('/knowledge/queue')
  }

  return (
    <Hero label={hero.label} title={hero.title} note={hero.note ?? undefined}>
      {hero.act === 'queue' && hero.press && (
        <Button asChild size="hero">
          <Link to="/knowledge/queue">{hero.press}</Link>
        </Button>
      )}
      {hero.act === 'raise' && hero.press && (
        <Button size="hero" variant="outline" onClick={() => void raise()}>
          {hero.press}
        </Button>
      )}
    </Hero>
  )
}
