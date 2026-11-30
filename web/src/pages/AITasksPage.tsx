import { AI_TASKS_NONE, AI_TASKS_NOTE, AI_TASKS_TITLE, BACK_BOARD, aiTaskPath, aiTaskTitle, scoreText } from '@climb/core'

import { api } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { Loaded } from '@/components/Loaded'
import { PageHeader } from '@/components/PageHeader'
import { PickPanel, PickRow } from '@/components/PickRow'

// the landed AI tasks, each opening its sitting: `web-app/pages/practice/ai-task/`
export function AITasksPage() {
  const listed = useLoaded((signal) => api.GET('/api/ai-tasks', { signal }), 'ai-tasks')
  return (
    <section className="space-y-section">
      <PageHeader back={{ to: '/', label: BACK_BOARD }} title={AI_TASKS_TITLE} note={AI_TASKS_NOTE} />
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
