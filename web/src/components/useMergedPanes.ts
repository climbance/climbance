import { pythonEditing } from '@climb/editor'
import { MergeView } from '@codemirror/merge'
import { EditorState, type Extension, RangeSetBuilder } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import { useEffect, useRef } from 'react'

import { editorLook, mergeLook, readOnlyLook } from '@/components/editorLook'

const shown = [
  ...pythonEditing(),
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  editorLook,
  readOnlyLook,
  mergeLook,
]

const follow = (from: EditorView, to: EditorView) => () => {
  to.scrollDOM.scrollTop = from.scrollDOM.scrollTop
}

/** One merge view of the recall against the form, its two editors placed in
 * two panes. The merge view's spacers align each editor's lines by that
 * editor's own heights, so the two stay level apart. */
export function useMergedPanes(yours: string | null, form: string | null) {
  const left = useRef<HTMLDivElement>(null)
  const right = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (yours === null || form === null || !left.current || !right.current) return
    const merged = new MergeView({
      a: { doc: yours, extensions: shown },
      b: { doc: form, extensions: shown },
    })
    left.current.appendChild(merged.a.dom)
    right.current.appendChild(merged.b.dom)
    // each pane scrolls its own editor, and the other follows
    const ab = follow(merged.a, merged.b)
    const ba = follow(merged.b, merged.a)
    merged.a.scrollDOM.addEventListener('scroll', ab)
    merged.b.scrollDOM.addEventListener('scroll', ba)
    merged.a.requestMeasure()
    merged.b.requestMeasure()
    return () => {
      merged.a.scrollDOM.removeEventListener('scroll', ab)
      merged.b.scrollDOM.removeEventListener('scroll', ba)
      merged.destroy()
    }
  }, [yours, form])
  return { left, right }
}

const changed = Decoration.line({ class: 'cm-changedLine' })

/** The merge view's line marks without its alignment, for panes stacked on a
 * phone: the merge view levels its editors by their offsets on the page. */
export function markedLines(numbers: number[], side: 'a' | 'b'): Extension {
  return [
    EditorView.editorAttributes.of({ class: `cm-merge-${side}` }),
    mergeLook,
    EditorView.decorations.of((view) => {
      const marks = new RangeSetBuilder<Decoration>()
      for (const number of numbers) {
        if (number > view.state.doc.lines) break
        const at = view.state.doc.line(number).from
        marks.add(at, at, changed)
      }
      return marks.finish()
    }),
  ]
}
