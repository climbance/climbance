import { AI_DRILLS_NONE, AI_DRILL_KINDS, AI_ENGINEERING_MENU, kindLabel, AI_TASKS_NONE, AI_TASKS_NOTE, OF, SECTION_AI_ENGINEERING, aiTaskPath, aiTaskTitle, scoreText } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'
import { loadedFrom, useKnowledge } from '@/knowledge/context'
import { filteredQuery } from '@/knowledge/filtered'
import { useLearner } from '@/knowledge/learner'
import { modulePath } from '@/knowledge/paths'

// the landed AI tasks, each opening its sitting: `web-app/pages/practice/ai-task/`
export function AITasksPage() {
  const listed = useLoaded((signal) => api.GET('/api/ai-tasks', { signal }), 'ai-tasks')
  return (
    <section className="space-y-section">
      <PageHeader title={AI_ENGINEERING_MENU[1].label} note={AI_TASKS_NOTE} />
      <Loaded of="the AI tasks" state={listed} blank={AI_TASKS_NONE}>
        {(tasks) => (
          <PickPanel>
            {tasks.map((task) => (
              <PickRow
                key={`${task.id}:${task.variant_id ?? ''}`}
                to={aiTaskPath(task)}
                title={aiTaskTitle(task)}
                stats={[
                  { label: 'documents', value: task.documents },
                  { label: 'hidden', value: task.hidden },
                  {
                    label: task.passed ? 'best, passed' : 'best',
                    value: task.best_hidden == null ? '–' : scoreText(task.best_hidden),
                  },
                ]}
              />
            ))}
          </PickPanel>
        )}
      </Loaded>
    </section>
  )
}

export function AIEngineeringPage() {
  const { catalog } = useLearner()
  return (
    <section className="space-y-section">
      <PageHeader title={SECTION_AI_ENGINEERING} />
      <PickPanel>
        <PickRow to={AI_ENGINEERING_MENU[1].href} title="Tasks" note={AI_TASKS_NOTE} stats={[]} />
        <PickRow to={AI_ENGINEERING_MENU[2].href} title="Drills" stats={[]} />
        {catalog?.courses.some((course) => course.slug === 'ai-eng') && (
          <PickRow to={modulePath('ai-eng')} title="AI Engineering Foundations" stats={[]} />
        )}
      </PickPanel>
    </section>
  )
}

export function AIDrillsPage() {
  const k = useKnowledge()
  const { catalog } = useLearner()
  const c = catalog?.courses.find((course) => course.slug === 'ai-eng')
  const kinds = catalog ? AI_DRILL_KINDS.filter((kind) => c?.kinds.includes(kind)) : undefined
  return (
    <section className="space-y-section">
      <PageHeader title="Drills" />
      <Loaded of={OF.aiDrills} state={loadedFrom(k, kinds)} blank={AI_DRILLS_NONE}>
        {(kinds) => (
          <PickPanel>
            {kinds.map((kind) => (
              <PickRow key={kind} to={filteredQuery({ course: 'ai-eng', kind }, '/ai-engineering/drills/study')} title={kindLabel(kind)} stats={[]} />
            ))}
          </PickPanel>
        )}
      </Loaded>
    </section>
  )
}
