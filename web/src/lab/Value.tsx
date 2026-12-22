import { LAB_WORDS } from '@climb/core'

// what one block draws of a value: an output can weigh a megabyte
const CHARS = 20_000
const ITEMS = 200

// a value a worker received or returned. Text reads as written and a list of
// texts as numbered items, since JSON would escape their line breaks
export function Value({ of }: { of: unknown }) {
  const texts = Array.isArray(of) && of.length > 0 && of.every((each) => typeof each === 'string')
  return (
    <div className="max-h-64 overflow-auto rounded-md bg-muted p-3 font-mono text-code">
      {texts ? (
        <>
          <ol className="flex list-decimal flex-col gap-2 pl-6 marker:text-muted-foreground">
            {of.slice(0, ITEMS).map((each, index) => (
              <li key={index}>
                <Text of={written(each)} />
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
    JSON.parse(text)
    return JSON.stringify(text)
  } catch {
    return text
  }
}
