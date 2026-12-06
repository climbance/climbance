import { EditorView } from '@codemirror/view'

// the web's editor look, shared by the editor and the recall's comparison
export const editorLook = EditorView.theme({
  '&': {
    height: '100%',
    fontSize: 'var(--text-code)',
    backgroundColor: 'var(--color-card)',
    color: 'var(--color-foreground)',
  },
  '.cm-scroller': { fontFamily: 'var(--font-mono)' },
  // flush in its pane: the pane is the frame, so the editor draws
  // none. The gutter takes no padding of its own: CodeMirror offsets
  // the first gutter element by the content's, and a second one would
  // drop every number below its line
  '.cm-content': { padding: '0.75rem 0' },
  '.cm-line': { padding: '0 0.75rem' },
  '.cm-gutters': {
    backgroundColor: 'var(--color-card)',
    color: 'var(--color-muted-foreground)',
    border: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 0.5rem 0 0.75rem' },
  '.cm-activeLine': { backgroundColor: 'var(--color-accent)' },
  '.cm-activeLineGutter': {
    backgroundColor: 'transparent',
    color: 'var(--color-foreground)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--color-foreground)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--color-code-selection)',
  },
})

// a read-only view has no caret, so the active line marks nothing
export const readOnlyLook = EditorView.theme({
  '& .cm-line.cm-activeLine': { backgroundColor: 'transparent' },
  '& .cm-gutterElement.cm-activeLineGutter': { color: 'inherit' },
})

const tint = (token: string, share: number) => `color-mix(in oklab, var(${token}) ${share}%, transparent)`

// the merge view's marks in one neutral colour on both sides: a line that
// differs is no verdict, which the pane's header line carries alone.
// Important over the merge view's base theme, whose light and dark selectors
// outrank a theme's
export const mergeLook = EditorView.theme({
  '& .cm-changedLine': { backgroundColor: 'var(--color-primary-container) !important' },
  '& .cm-changedText': { background: `${tint('--color-primary', 16)} !important` },
  '& .cm-changedLineGutter': { background: 'var(--color-primary) !important' },
  '.cm-mergeSpacer': { backgroundColor: 'var(--color-muted)' },
})
