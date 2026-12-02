import { Crosshair, Gauge, Pause, Play } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'

import {
  knowledgeModuleSlug,
  moduleSummary,
  summary,
  aimedAt,
  aimFocus,
  type CourseStatus,
  dueCount,
  foundationsProgress,
  foundationsTopics,
  focusOn,
  startLabel,
  type Focus,
  MODULE_FOCUS,
  MODULE_FOCUS_HERE,
  MODULE_FOCUSED,
  MODULE_GROUPS_TAB,
  MODULE_MAP_TAB,
  MODULE_MISSING,
  MODULE_OPTIONAL_TOPICS,
  MODULE_PAUSE,
  MODULE_RESUME,
  MODULE_START,
  PLACEMENT_PRESS,
  moduleMeta,
  newRecord,
  BACK_KNOWLEDGE,
  OF,
  BACK_BOARD,
} from '@climb/core'

import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PageSection } from '@/components/PageSection'
import { SectionBar } from '@/components/SectionBar'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { useLearner } from '@/knowledge/learner'
import { ModuleMap } from '@/knowledge/ModuleMap'
import { placementPath } from '@/knowledge/paths'
import { StartSheet, type Scope } from '@/knowledge/StartSheet'
import { useSections } from '@/lib/sections'
import { cn } from '@/lib/utils'

const HOME = '/knowledge'

// where each group of one module stands: `web-app/pages/knowledge/module/`
export function ModulePage() {
  const { module: segment = '' } = useParams()
  const module = knowledgeModuleSlug(segment)
  // a module opened from the board returns there: `web-app/pages/practice/board/`
  const [params] = useSearchParams()
  const from = params.get('from')
  const k = useKnowledge()
  const navigate = useNavigate()
  const { catalog, focus, board, now } = useLearner()
  const [tab, setTab] = useState<'groups' | 'map'>(params.get('tab') === 'map' ? 'map' : 'groups')
  const [optionalOpenFor, setOptionalOpenFor] = useState<string | null>(null)
  const [starting, setStarting] = useState<Scope | null>(null)

  const page = useMemo(() => {
    // named explicitly, so a paused module reads too
    const b = board(module)
    const c = b?.courses[0]
    if (!catalog || !b) return undefined
    return c ? { b, c } : null
  }, [catalog, board, module])
  const sections = useSections(
    page ? page.c.topics.filter((t) => !t.optional).map((t) => ({ id: t.slug, label: t.title })) : [],
  )

  function aim(f: Focus) {
    void k.add('focus', newRecord.focus(aimFocus(focus, f)))
  }

  function setStatus(status: CourseStatus) {
    void k.add('status', newRecord.status(module, status))
  }

  const aimed = (topic: string | null, sub: string | null) => aimedAt(focus, module, topic, sub)

  return (
    <section className="space-y-section">
      <PageHeader
        back={
          from === 'board' ? { to: '/algorithms', label: BACK_BOARD } : { to: HOME, label: BACK_KNOWLEDGE }
        }
        title={page?.c.title ?? module}
        // the lines identifying the module sit under its title, as every
        // page's note does, and read while the page loads too
        note={
          page && (
            <>
              <p>{moduleMeta(page.c.topics.length, dueCount(page.b, now), page.c.paused)}</p>
              <p>{moduleSummary(summary(page.b, now))}</p>
            </>
          )
        }
      />
      <Loaded
        of={OF.module}
        state={loadedFrom(k, page === undefined ? undefined : { page })}
        blank={MODULE_MISSING}
        blankWhen={(x) => x.page === null}
      >
        {({ page }) => {
          if (!page) return null
          const { b, c } = page
          const topics = foundationsTopics(b, c)
          const core = topics.filter((t) => !t.optional)
          const optional = topics.filter((t) => t.optional)
          const optionalOpen = optionalOpenFor === module
          const renderTopic = (t: (typeof topics)[number], optional = false) => (
            <PageSection
              key={t.slug}
              id={t.slug}
              title={t.title}
              count={t.rows.length}
              sub={optional}
              body="bare"
              closed={sections.closed(t.slug)}
              onToggle={sections.toggle}
              aside={
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setStarting({
                        course: module,
                        topic: t.slug,
                        sub: null,
                      })
                    }
                  >
                    <Play />
                    {MODULE_START}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={aimed(t.slug, null)}
                    onClick={() => aim({ course: module, topic: t.slug, sub: null })}
                  >
                    <Crosshair />
                    {aimed(t.slug, null) ? MODULE_FOCUSED : MODULE_FOCUS}
                  </Button>
                  {t.placeable && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void navigate(placementPath(module, t.slug))}
                    >
                      <Gauge />
                      {PLACEMENT_PRESS}
                    </Button>
                  )}
                </>
              }
            >
              <p className="text-meta tabular-nums">{t.progress.line}</p>
              <ul className="divide-y">
                {t.rows.map((row) => (
                  <li key={row.sub} className="flex items-center gap-stack py-1">
                    <button
                      type="button"
                      aria-label={startLabel(row.title)}
                      className={cn('flex-1 text-left hover:underline', aimed(t.slug, row.sub) && 'font-medium text-brand-deep')}
                      onClick={() => setStarting({ course: module, topic: t.slug, sub: row.sub })}
                    >
                      {row.title}
                    </button>
                    <span className="text-meta tabular-nums">{row.progress.line}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={focusOn(row.title)}
                      aria-pressed={aimed(t.slug, row.sub)}
                      onClick={() => aim({ course: module, topic: t.slug, sub: row.sub })}
                    >
                      <Crosshair className={cn(aimed(t.slug, row.sub) && 'text-brand-deep')} />
                    </Button>
                  </li>
                ))}
              </ul>
            </PageSection>
          )
          return (
            <section className="space-y-section">
              <div className="flex flex-wrap items-center gap-stack">
                <Button
                  onClick={() =>
                    setStarting({
                      course: module,
                      topic: null,
                      sub: null,
                    })
                  }
                >
                  {MODULE_START}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={aimed(null, null)}
                  onClick={() => aim({ course: module, topic: null, sub: null })}
                >
                  <Crosshair />
                  {aimed(null, null) ? MODULE_FOCUSED : MODULE_FOCUS_HERE}
                </Button>
                {c.paused ? (
                  <Button variant="outline" size="sm" onClick={() => setStatus('active')}>
                    <Play />
                    {MODULE_RESUME}
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" onClick={() => setStatus('paused')}>
                    <Pause />
                    {MODULE_PAUSE}
                  </Button>
                )}
              </div>

              <p className="text-meta tabular-nums">{foundationsProgress(b, c).line}</p>

              {/* the groups and the map are two tabs of one page: `web-app/README.md`, The structure */}
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                value={tab}
                onValueChange={(v) => v && setTab(v as 'groups' | 'map')}
              >
                <ToggleGroupItem value="groups">{MODULE_GROUPS_TAB}</ToggleGroupItem>
                <ToggleGroupItem value="map">{MODULE_MAP_TAB}</ToggleGroupItem>
              </ToggleGroup>

              {tab === 'map' && (
                <ModuleMap
                  c={c}
                  b={b}
                  focus={focus}
                  onStart={setStarting}
                  onAim={(topic, sub) => aim({ course: module, topic, sub })}
                />
              )}

              {tab === 'groups' && (
                <SectionBar
                  items={sections.items}
                  current={sections.current}
                  onJump={sections.jump}
                />
              )}
              {tab === 'groups' && core.map((t) => renderTopic(t))}
              {tab === 'groups' && optional.length > 0 && (
                <PageSection
                  id="optional-topics-section"
                  title={MODULE_OPTIONAL_TOPICS}
                  body="bare"
                  closed={!optionalOpen}
                  onToggle={() => setOptionalOpenFor(optionalOpen ? null : module)}
                >
                  <div className="space-y-section">
                    {optional.map((t) => renderTopic(t, true))}
                  </div>
                </PageSection>
              )}

              <StartSheet scope={starting} onClose={() => setStarting(null)} />
            </section>
          )
        }}
      </Loaded>
    </section>
  )
}
