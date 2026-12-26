import { linter, lintKeymap } from '@codemirror/lint'
import { EditorView, keymap } from '@codemirror/view'

import { marksOf } from '@/lab/tiers'

// how long the typing rests before the code is marked
const PAUSE = 750

const look = EditorView.theme({
  '.cm-lintRange-error': {
    backgroundImage: 'none',
    textDecoration: 'underline wavy var(--color-destructive) 1px',
    textUnderlineOffset: '3px',
  },
  '.cm-tooltip.cm-tooltip-lint, .cm-tooltip.cm-tooltip-hover, .cm-panels': {
    backgroundColor: 'var(--color-popover)',
    color: 'var(--color-popover-foreground)',
    borderColor: 'var(--color-border)',
  },
  '.cm-diagnostic': { padding: '0.5rem 0.75rem', fontFamily: 'var(--font-mono)' },
  '.cm-diagnostic-error': { borderLeft: '3px solid var(--color-destructive)' },
  '.cm-panel.cm-panel-lint ul [aria-selected]': { backgroundColor: 'var(--color-accent)' },
})

// underlines the mistakes in a function's model calls. F8 goes to the next:
// `web-app/pages/lab/model-calls.md`
export const callMarks = [
  linter(({ state }) => marksOf(state.doc.toString()).map(({ from, to, says }) => ({ from, to, message: says, severity: 'error' as const })), {
    delay: PAUSE,
  }),
  keymap.of(lintKeymap),
  look,
]
