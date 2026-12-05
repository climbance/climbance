import { narrowIndent, pythonEditing } from '@climb/editor'
import { defaultKeymap, historyKeymap, indentWithTab } from '@codemirror/commands'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'

// replacing the document is one transaction, so the editor's undo takes it back
export type EditorHandle = { replace: (code: string) => void; insert: (code: string) => void }

type Props = {
  // read once, at mount: a function lets a remounted editor take what was
  // typed rather than the text the page opened with
  initial: string | (() => string)
  onChange: (code: string) => void
  onSubmit: () => void
  handle?: Ref<EditorHandle>
  autoFocus?: boolean
  readOnly?: boolean
}

// a phone's browser wraps a long line as the app does, where scrolling it
// sideways would carry every other line out of view
const PHONE = '(max-width: 40rem)'
const fitted = (narrow: boolean) => (narrow ? narrowIndent() : [])

const locked = (readOnly: boolean) => [
  EditorState.readOnly.of(readOnly),
  EditorView.editable.of(!readOnly),
]

// the shared Python setup, with the web's own keymap and look
export function CodeEditor({
  initial,
  onChange,
  onSubmit,
  handle,
  autoFocus = true,
  readOnly = false,
}: Props) {
  const lock = useRef(new Compartment())
  const fit = useRef(new Compartment())
  const host = useRef<HTMLDivElement>(null)
  const live = useRef<EditorView | null>(null)
  useImperativeHandle(handle, () => ({
    replace(code) {
      const view = live.current
      if (!view) return
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: code } })
      view.focus()
    },
    insert(code) {
      const view = live.current
      if (!view) return
      const { doc, selection } = view.state
      const range = selection.main
      const from = range.empty ? doc.lineAt(range.from).from : range.from
      const to = range.empty ? from : range.to
      const before = from > 0 && doc.sliceString(from - 1, from) !== '\n' ? '\n' : ''
      const after = to < doc.length && doc.sliceString(to, to + 1) !== '\n' ? '\n' : ''
      view.dispatch({
        changes: { from, to, insert: before + code + after },
        selection: { anchor: from + before.length, head: from + before.length + code.length },
        scrollIntoView: true,
      })
      view.focus()
    },
  }))
  const changed = useRef(onChange)
  const submitted = useRef(onSubmit)
  useLayoutEffect(() => {
    changed.current = onChange
    submitted.current = onSubmit
  })

  useEffect(() => {
    if (!host.current) return
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: typeof initial === 'function' ? initial() : initial,
        extensions: [
          ...pythonEditing(),
          lock.current.of(locked(readOnly)),
          fit.current.of(fitted(matchMedia(PHONE).matches)),
          // ahead of the default keymap, where Mod-Enter inserts a blank line
          keymap.of([
            { key: 'Mod-Enter', run: () => (submitted.current(), true) },
            ...defaultKeymap,
            ...historyKeymap,
            indentWithTab,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed.current(update.state.doc.toString())
          }),
          EditorView.theme({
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
          }),
        ],
      }),
    })
    live.current = view
    if (autoFocus) view.focus()
    const phone = matchMedia(PHONE)
    const refit = () => view.dispatch({ effects: fit.current.reconfigure(fitted(phone.matches)) })
    phone.addEventListener('change', refit)
    return () => {
      phone.removeEventListener('change', refit)
      live.current = null
      view.destroy()
    }
    // created once per mount: `initial` seeds the document and is never
    // pushed into a live editor, which would move the cursor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // switched on the live editor, which keeps its cursor and scroll
  useEffect(() => {
    live.current?.dispatch({ effects: lock.current.reconfigure(locked(readOnly)) })
  }, [readOnly])

  return <div ref={host} className="h-full overflow-hidden bg-card" />
}
