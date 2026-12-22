import {
  loadingLine,
  OF,
  PROBLEM_TAB,
  type ProblemFrom,
  RUN,
  sittingBack,
  SUBMISSIONS,
  submitLabel,
  submitShortcut,
} from '@climb/core'
import { Code2, FileText, History } from 'lucide-react'
import type { ReactNode } from 'react'

import { BackLink } from '@/components/BackLink'
import {
  EditorWithResults,
  PracticePanes,
  TabbedPane,
  WorkspaceFrame,
  WorkspacePane,
} from '@/components/CodingWorkspace'
import { TimerPress } from '@/components/TimerPress'
import { Button } from '@/components/ui/button'
import { fromPath } from '@/lib/paths'

// the shortcut's keys are named as the platform names them
const MAC = /Mac|iPhone|iPad/.test(navigator.userAgent)

// Submit's shortcut inside the press, hidden at narrow widths
export function SubmitShortcut() {
  return (
    <kbd aria-hidden className="hidden font-mono text-micro opacity-70 sm:inline">
      {submitShortcut(MAC)}
    </kbd>
  )
}

export function SittingBack({ from }: { from: ProblemFrom }) {
  return <BackLink to={fromPath(from)} label={sittingBack(from)} />
}

// the timer's place in the toolbar, so the toolbar keeps its height on a
// phone, where the press takes a row of its own
export function OpeningTimer() {
  return (
    <TimerPress
      timer={null}
      clock={{ elapsedSec: null, at: 0 }}
      solvedSec={null}
      onMove={() => {}}
      disabled
    />
  )
}

const TABS = [
  { id: 'problem', label: PROBLEM_TAB, icon: <FileText /> },
  { id: 'submissions', label: SUBMISSIONS, icon: <History /> },
]
// a title, the line of facts under it, then two paragraphs
const BARS = ['h-6 w-3/5', 'h-4 w-2/5', 'mt-3 h-4 w-full', 'h-4 w-full', 'h-4 w-4/5', 'mt-3 h-4 w-full', 'h-4 w-2/3']

// the sitting's panes before its statement arrives, holding nothing to press:
// `web-app/pages/problems/problem/`. `children` is a read's failure, which
// takes the statement's place and keeps its Retry
export function OpeningPanes({ children }: { children?: ReactNode }) {
  const failed = Boolean(children)
  return (
    <>
      {!failed && (
        <p role="status" className="sr-only">
          {loadingLine(OF.problem)}
        </p>
      )}
      {/* the strip naming where the problem came from: three lines on a phone */}
      <div className="mx-2 mb-2 min-h-16 shrink-0 rounded-md bg-card sm:min-h-9" />
      <div className="contents" inert={!failed}>
        <PracticePanes
          side={{ tabs: TABS, active: 'problem', onSelect: () => {} }}
          problem={
            <TabbedPane label="Problem" tabs={TABS} active="problem" onSelect={() => {}} deskTabs>
              {failed ? (
                children
              ) : (
                // shown after a fifth of a second, so a quick read draws none
                <div
                  data-placeholder
                  className="animate-in space-y-3 delay-200 duration-300 fill-mode-both fade-in"
                >
                  {BARS.map((bar, index) => (
                    <div
                      key={index}
                      className={`animate-pulse rounded bg-muted motion-reduce:animate-none ${bar}`}
                    />
                  ))}
                </div>
              )}
            </TabbedPane>
          }
          code={
            <WorkspacePane
              label="solve.py"
              icon={<Code2 />}
              flush
              deskHeader
              footer={
                <>
                  <Button variant="outline" disabled>
                    {RUN}
                  </Button>
                  <Button disabled>
                    {submitLabel()}
                    <SubmitShortcut />
                  </Button>
                </>
              }
            >
              <EditorWithResults editor={null} testcase={<></>} tab="testcase">
                {null}
              </EditorWithResults>
            </WorkspacePane>
          }
        />
      </div>
    </>
  )
}

// the whole window while the sitting's own code loads. An assisted sitting
// reopened from its link has no timer
export function SittingOpening({ from, timed }: { from: ProblemFrom; timed: boolean }) {
  return (
    <WorkspaceFrame navigation={<SittingBack from={from} />} actions={timed && <OpeningTimer />}>
      <OpeningPanes />
    </WorkspaceFrame>
  )
}
