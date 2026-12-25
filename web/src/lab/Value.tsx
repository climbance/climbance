import { LAB_WORDS } from '@climb/core'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'

// what one block draws of a value: an output can weigh a megabyte
const CHARS = 20_000
const ITEMS = 200

const BLOCK = 'max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-code'

// a value a worker received or returned. Text reads as written and a list of
// texts as numbered items, since JSON would escape their line breaks
export function Value({ of }: { of: unknown }) {
  if (typeof of === 'string' && indentedJson(of) !== null)
    return (
      <>
        <Written of={of} />
        <p className="text-meta text-muted-foreground">{LAB_WORDS.jsonText}</p>
      </>
    )
  const texts = Array.isArray(of) && of.length > 0 && of.every((each) => typeof each === 'string')
  return (
    <div className={BLOCK}>
      {texts ? (
        <>
          <ol className="flex list-decimal flex-col gap-2 pl-6 marker:text-muted-foreground">
            {of.slice(0, ITEMS).map((each, index) => (
              <li key={index}>
                <Text of={written(each)} />
                {indentedJson(each) !== null && (
                  <p className="font-sans text-meta text-muted-foreground">{LAB_WORDS.jsonText}</p>
                )}
              </li>
            ))}
          </ol>
          {of.length > ITEMS && <More count={of.length - ITEMS} />}
        </>
      ) : (
        <Text of={typeof of === 'string' ? written(of) : JSON.stringify(of, null, 2)} />
      )}
    </div>
  )
}

// a text a model was sent or wrote, as it is. One that is a JSON object or a
// list opens indented, a press away from the exact text
export function Written({ of, indent = true }: { of: string; indent?: boolean }) {
  const [exact, setExact] = useState(false)
  const [all, setAll] = useState(false)
  const json = useMemo(() => (indent ? indentedJson(of) : null), [of, indent])
  const text = json !== null && !exact ? json : of
  return (
    <div className="flex flex-col items-start gap-1">
      <pre className={`w-full break-words whitespace-pre-wrap ${BLOCK}`}>{all ? text : text.slice(0, CHARS)}</pre>
      {(json !== null || (!all && text.length > CHARS)) && (
        <div className="flex flex-wrap gap-2">
          {json !== null && (
            <Button size="compact" variant="outline" onClick={() => setExact(!exact)}>
              {exact ? LAB_WORDS.indented : LAB_WORDS.exactText}
            </Button>
          )}
          {!all && text.length > CHARS && (
            <Button size="compact" variant="outline" onClick={() => setAll(true)}>
              {LAB_WORDS.showAll(text.length)}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function Text({ of }: { of: string }) {
  return (
    <>
      <pre className="break-words whitespace-pre-wrap">{of.slice(0, CHARS)}</pre>
      {of.length > CHARS && <More count={of.length - CHARS} />}
    </>
  )
}

const More = ({ count }: { count: number }) => (
  <p className="mt-2 text-meta text-muted-foreground">{LAB_WORDS.more(count)}</p>
)

// quoted where it would read as another type, as the text "5" beside the number
function written(text: string): string {
  if (text.trim() === '') return JSON.stringify(text)
  try {
    const value: unknown = JSON.parse(text)
    // an object or a list says what it is, and quotes would escape its lines
    return typeof value === 'object' && value !== null ? text : JSON.stringify(text)
  } catch {
    return text
  }
}

// a text that is a JSON object or a list as a whole, indented
function indentedJson(text: string): string | null {
  if (!/^\s*[[{]/.test(text)) return null
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return null
  }
}
