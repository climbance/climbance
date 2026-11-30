import {
  DECISION_FIELDS,
  DECISION_HEADERS,
  DECISION_RULE,
  DECISION_TAKE,
  DECISION_WAITS,
  decisionChoice,
  decisionChosen,
  decisionFieldLabel,
  costRatioText,
  decideAI,
  decisionPrompt,
  decisionTitle,
  decisionVerdict,
  designRows,
  scoreErrorText,
  scoreText,
  type AIDecisionView,
  type AISittingView,
} from '@climb/core'
import { useState } from 'react'

import { api } from '@/api/client'
import { Inline } from '@/components/Inline'
import { Panel } from '@/components/Panel'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

type Field = (typeof DECISION_FIELDS)[number]['name']

// the sitting's design decision, taken before the first hidden grading:
// `web-app/pages/practice/ai-task/`
export function AIDecisionPanel({
  view,
  decision,
  onDecided,
  onRefused,
}: {
  view: AISittingView
  decision: AIDecisionView
  onDecided: (view: AISittingView) => void
  onRefused: (refused: string) => void
}) {
  const [keep, setKeep] = useState<'keep' | 'remove'>('keep')
  const [typed, setTyped] = useState<Record<Field, string>>({
    kept_score: '',
    kept_cost: '',
    removed_score: '',
    removed_cost: '',
  })
  const stage = decision.stage
  const numbers = Object.fromEntries(DECISION_FIELDS.map(({ name }) => [name, Number(typed[name])])) as Record<
    Field,
    number
  >
  const ok = DECISION_FIELDS.every(({ name }) => typed[name].trim() !== '' && Number.isFinite(numbers[name]))
  const over = view.sitting.ended_at != null

  async function decide() {
    const sent = await decideAI(api, view.sitting.id, { keep: keep === 'keep', ...numbers })
    if (sent.ok) onDecided(sent.value)
    else onRefused(sent.refused)
  }

  if (decision.answer) {
    const verdict = decisionVerdict(decision)
    const rows = designRows(decision)
    return (
      <Panel className="space-y-stack text-meta">
        <div className="font-medium">{decisionTitle(stage)}</div>
        <div>{decisionChosen(stage, decision.answer.keep)}</div>
        {verdict ? (
          <>
            <div className="font-medium">{verdict}</div>
            <p className="text-muted-foreground">{DECISION_RULE}</p>
            <table className="w-full">
              <thead className="text-muted-foreground">
                <tr className="text-left">
                  {DECISION_HEADERS.map((header, n) => (
                    <th key={n} className="font-normal">
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.design} className={row.won ? 'font-medium' : undefined}>
                    <td>
                      {row.design}
                      {row.won && ' (winner)'}
                    </td>
                    <td>{scoreText(row.measuredScore)}</td>
                    <td>{scoreText(row.predictedScore)}</td>
                    <td>{scoreErrorText(row.scoreError)}</td>
                    <td>{row.measuredCost.toFixed(1)}</td>
                    <td>{row.predictedCost.toFixed(1)}</td>
                    <td>{costRatioText(row.costRatio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="text-muted-foreground">{DECISION_WAITS}</p>
        )}
      </Panel>
    )
  }

  if (over) return null
  return (
    <Panel className="space-y-stack text-meta">
      <div className="font-medium">{decisionTitle(stage)}</div>
      <p>
        <Inline text={decisionPrompt(stage)} />
      </p>
      <RadioGroup value={keep} onValueChange={(value) => setKeep(value as 'keep' | 'remove')}>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="decision-keep" value="keep" />
          <Label htmlFor="decision-keep">{decisionChoice(stage, true)}</Label>
        </div>
        <div className="flex items-center gap-2">
          <RadioGroupItem id="decision-remove" value="remove" />
          <Label htmlFor="decision-remove">{decisionChoice(stage, false)}</Label>
        </div>
      </RadioGroup>
      <div className="grid grid-cols-[auto_6rem] items-center gap-stack">
        {DECISION_FIELDS.map(({ name, keep: kept, what }) => (
          <div key={name} className="contents">
            <Label htmlFor={name}>{decisionFieldLabel(stage, kept, what)}</Label>
            <Input
              id={name}
              inputMode="decimal"
              className="tabular-nums"
              value={typed[name]}
              onChange={(event) => setTyped({ ...typed, [name]: event.target.value })}
            />
          </div>
        ))}
      </div>
      <Button disabled={!ok} onClick={() => void decide()}>
        {DECISION_TAKE}
      </Button>
    </Panel>
  )
}
