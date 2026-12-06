import { Disclosure } from 'climbance'

const Case = ({ open }: { open?: boolean }) => (
  <ol className="w-96 font-mono text-meta">
    <li>
      <Disclosure
        defaultOpen={open}
        summary={(whole) => (
          <>
            <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground">3</span>
            <code className="min-w-0 flex-1 truncate">{whole ? '' : '[2, 7, 11, 15], 9 → [0, 1]'}</code>
            <span className="shrink-0 font-sans text-muted-foreground">sample</span>
          </>
        )}
      >
        <pre className="py-2 pl-11 whitespace-pre-wrap">{'nums = [2, 7, 11, 15]\ntarget = 9\n→ [0, 1]'}</pre>
      </Disclosure>
    </li>
  </ol>
)

export const Closed = () => <Case />

export const Open = () => <Case open />
