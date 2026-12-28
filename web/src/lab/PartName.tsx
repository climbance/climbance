import { LAB_WORDS } from '@climb/core'
import { Pencil } from 'lucide-react'
import { useEffect, useId, useRef, useState, type RefObject } from 'react'

import { ErrorLine } from '@/components/ErrorLine'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

// the panel's heading, where a function is renamed: `web-app/pages/lab/README.md`
export function PartName({
  title,
  heading,
  name,
  naming,
  onNaming,
  onRename,
  onLost,
}: {
  title: string
  heading: RefObject<HTMLHeadingElement | null>
  // of a function, the one part that can be renamed
  name: string | null
  naming: boolean
  onNaming: (on: boolean) => void
  // why the name was refused, or null
  onRename: (name: string) => Promise<string | null>
  // the refusal of a name whose field is gone
  onLost: (why: string) => void
}) {
  return (
    <div className="flex h-8 min-w-0 flex-1 items-center max-sm:basis-full">
      {/* stays while the name is edited, so the panel keeps its heading */}
      <h2
        ref={heading}
        tabIndex={-1}
        className={naming ? 'sr-only' : 'flex h-8 min-w-0 items-center px-3 text-meta font-medium -outline-offset-3!'}
      >
        <span className="truncate">{title}</span>
      </h2>
      {name !== null &&
        (naming ? (
          <Field name={name} heading={heading} onClose={() => onNaming(false)} onRename={onRename} onLost={onLost} />
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={LAB_WORDS.rename(name)}
            title={LAB_WORDS.rename(name)}
            onClick={() => onNaming(true)}
          >
            <Pencil />
          </Button>
        ))}
    </div>
  )
}

function Field({
  name,
  heading,
  onClose,
  onRename,
  onLost,
}: {
  name: string
  heading: RefObject<HTMLHeadingElement | null>
  onClose: () => void
  onRename: (name: string) => Promise<string | null>
  onLost: (why: string) => void
}) {
  const [text, setText] = useState(name)
  const [refused, setRefused] = useState<{ why: string; text: string } | null>(null)
  const field = useRef<HTMLInputElement>(null)
  // read at once: Enter closes the field, whose blur would save again
  const busy = useRef(false)
  const says = useId()
  useEffect(() => {
    field.current?.focus()
    field.current?.select()
  }, [])

  function close(focus: boolean) {
    busy.current = true
    if (focus) heading.current?.focus()
    onClose()
  }

  async function save(focus: boolean) {
    // a refused name left as it is stays, with its reason
    if (busy.current || refused?.text === text) return
    if (text.trim() === name) return close(focus)
    busy.current = true
    const why = await onRename(text)
    busy.current = false
    const still = field.current
    if (why === null) {
      if (still) close(focus && document.activeElement === still)
    } else if (still) setRefused({ why, text })
    else onLost(why)
  }

  const why = refused?.text === text ? refused.why : null
  return (
    <div className="relative min-w-0 flex-1 px-1">
      <Input
        ref={field}
        value={text}
        aria-label={LAB_WORDS.name}
        aria-invalid={why !== null || undefined}
        aria-describedby={why === null ? undefined : says}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="h-7 focus-visible:ring-0 aria-invalid:ring-0"
        onChange={({ target }) => setText(target.value)}
        onBlur={() => void save(false)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') {
            event.preventDefault()
            void save(true)
          }
          // the panel would take it to close the part
          if (event.key === 'Escape') {
            event.preventDefault()
            // a name already sent cannot be taken back here
            if (!busy.current) close(true)
          }
        }}
      />
      {why !== null && (
        <div id={says} role="alert" className="absolute top-full left-1 z-10 mt-1 max-w-full rounded-md border bg-popover px-2 py-1">
          <ErrorLine>{why}</ErrorLine>
        </div>
      )}
    </div>
  )
}
