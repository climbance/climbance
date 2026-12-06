import {
  JUDGE_NEXT,
  JUDGE_NONE,
  JUDGE_NOTE,
  JUDGE_SUBMIT,
  JUDGE_TITLE,
  VERDICTS,
  judge,
  judgeCorrection,
  judgeExample,
  nextJudged,
  separatingLines,
  verdictPassed,
} from '@climb/core'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

import { api } from '@/api/client'
import type { components } from '@climb/core'
import { ErrorLine } from '@/components/ErrorLine'
import { PageHeader } from '@/components/PageHeader'
import { Panel } from '@/components/Panel'
import { WrappedText } from '@/components/PythonCode'
import { Button } from '@/components/ui/button'
import { FlawCall } from '@/knowledge/FlawStated'
import { cn } from '@/lib/utils'
import { exerciseBack } from '@/lib/paths'

type JudgedItem = components['schemas']['JudgedItem']
type JudgeDecided = components['schemas']['JudgeDecided']

// one item at a time: read, call it Correct or tap the wrong line, Submit, read
// the decision and its separating case, then Next. `web-app/pages/cards/judging/`
export function JudgePage() {
  const [params] = useSearchParams()
  const card = params.get('card')
  const [item, setItem] = useState<JudgedItem | null | undefined>(undefined)
  const [clean, setClean] = useState(false)
  const [tapped, setTapped] = useState<number | null>(null)
  const [decided, setDecided] = useState<JudgeDecided | null>(null)
  const [refused, setRefused] = useState<string | null>(null)

  const [round, setRound] = useState(0)

  useEffect(() => {
    let live = true
    void nextJudged(api, card).then((next) => {
      if (!live) return
      if (next.ok) setItem(next.value)
      else setRefused(next.refused)
    })
    return () => {
      live = false
    }
  }, [card, round])

  // Next clears the answer in the press itself, and the effect fetches
  function another() {
    setClean(false)
    setTapped(null)
    setDecided(null)
    setRefused(null)
    setRound((one) => one + 1)
  }

  async function send(line: number | null) {
    if (!item) return
    const answered = await judge(api, item.item_id, line)
    if (answered.ok) setDecided(answered.value)
    else setRefused(answered.refused)
  }

  return (
    <section className="space-y-section">
      <PageHeader
        back={exerciseBack(card, item?.card_title)}
        title={item ? item.template_title : JUDGE_TITLE}
        note={item ? item.card_title : JUDGE_NOTE}
      />
      {refused && <ErrorLine>{refused}</ErrorLine>}
      {item === null && <p className="text-meta text-muted-foreground">{JUDGE_NONE}</p>}
      {item && (
        <div className="space-y-stack">
          <p className="text-meta text-muted-foreground">{item.asks}</p>
          <p className="font-mono text-meta">{judgeExample(item.example)}</p>
          <Panel className="overflow-hidden p-0">
            <ol className="font-mono text-meta">
              {item.lines.map((line, index) => {
                const number = index + 1
                const flawed = decided?.line === number
                return (
                  <li key={number}>
                    <button
                      type="button"
                      disabled={decided !== null}
                      onClick={() => {
                        setTapped(number)
                        setClean(false)
                      }}
                      className={cn(
                        'flex w-full gap-3 px-3 py-1 text-left disabled:cursor-default',
                        !decided && 'hover:bg-accent',
                        tapped === number && 'bg-accent',
                        flawed && 'border-l-4 border-verdict-wrong',
                      )}
                    >
                      <span className="w-6 shrink-0 text-right text-muted-foreground select-none">
                        {number}
                      </span>
                      {/* a wrap continues under the line's own indent: `web-app/design-system.md` */}
                      <span className="min-w-0 flex-1 whitespace-pre">
                        <WrappedText code={line || ' '} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </Panel>

          {!decided && (
            <>
              <FlawCall
                on={clean}
                onClean={() => {
                  setClean(true)
                  setTapped(null)
                }}
              />
              <div>
                <Button
                  disabled={!clean && tapped === null}
                  onClick={() => void send(clean ? null : tapped)}
                >
                  {JUDGE_SUBMIT}
                </Button>
              </div>
            </>
          )}

          {decided && (
            <Panel className="space-y-2">
              <p
                className={cn(
                  'font-medium',
                  verdictPassed(decided.verdict) ? 'text-verdict-passed' : 'text-verdict-wrong',
                )}
              >
                {VERDICTS[decided.verdict]}
              </p>
              {(() => {
                const fix = judgeCorrection(decided)
                return (
                  fix && (
                    <div>
                      <p className="text-meta text-muted-foreground">{fix.label}</p>
                      <pre className="font-mono text-meta whitespace-pre-wrap">{fix.code.trim()}</pre>
                    </div>
                  )
                )
              })()}
              {separatingLines(decided).map((line) => (
                <p key={line} className="font-mono text-meta">
                  {line}
                </p>
              ))}
              <Button onClick={another}>{JUDGE_NEXT}</Button>
            </Panel>
          )}
        </div>
      )}
    </section>
  )
}
