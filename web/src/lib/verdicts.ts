import { failures, OUTCOME_LABELS, SEVEREST, severest } from '@climb/core'
import { Check, CircleAlert, Clock, X } from 'lucide-react'

export { failures, SEVEREST, severest }

// one token and one icon per outcome, beside the label core gives it: `web-app/design-system.md` gives why
// a wrong answer and a timeout are not one colour
export const OUTCOME = {
  passed: {
    label: OUTCOME_LABELS.passed,
    mark: 'bg-verdict-passed',
    text: 'text-verdict-passed',
    icon: Check,
  },
  wrong: {
    label: OUTCOME_LABELS.wrong,
    mark: 'bg-verdict-wrong',
    text: 'text-verdict-wrong',
    icon: X,
  },
  timeout: {
    label: OUTCOME_LABELS.timeout,
    mark: 'bg-verdict-timeout',
    text: 'text-verdict-timeout',
    icon: Clock,
  },
  crashed: {
    label: OUTCOME_LABELS.crashed,
    mark: 'bg-verdict-crashed',
    text: 'text-verdict-crashed',
    icon: CircleAlert,
  },
} as const

export type Outcome = keyof typeof OUTCOME
