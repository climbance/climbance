import { type ReactNode, useEffect } from 'react'
import { Button, RowDialog } from 'climbance'

// RowDialog focuses itself on open; the card shows the resting state, not the keyboard ring
function Resting({ children }: { children: ReactNode }) {
  useEffect(() => {
    const id = requestAnimationFrame(() => (document.activeElement as HTMLElement | null)?.blur())
    return () => cancelAnimationFrame(id)
  }, [])
  return <>{children}</>
}

const dialog = (opened: string, position: string) => ({
  opened,
  last: opened,
  page: 1,
  open: () => {},
  close: () => {},
  step: () => {},
  turn: () => {},
  position,
})

export const Question = () => (
  <Resting>
    <RowDialog
      dialog={dialog('py-functions-default-args', '12 of 133')}
      title={<code>py-functions-default-args</code>}
      head={
        <p className="text-meta text-muted-foreground">
          Functions and scope · level 1 · output · choice
        </p>
      }
    >
      <div className="space-y-2 rounded-xl border p-4">
        <p className="text-body">What does this print?</p>
        <pre className="font-mono text-meta">
          {'def add(x, seen=[]):\n    seen.append(x)\n    return seen\n\nadd(1)\nprint(add(2))'}
        </pre>
        <p className="text-body font-medium">[1, 2]</p>
      </div>
      <p className="text-meta text-muted-foreground">Taught by: Default arguments are evaluated once</p>
    </RowDialog>
  </Resting>
)

export const WithCommands = () => (
  <Resting>
    <RowDialog
      dialog={dialog('koko-bananas', '5 of 41')}
      title="Smallest eating speed"
      head={
        <p className="text-meta text-muted-foreground">
          binary-search · medium · 1480 standing · 14 cases
        </p>
      }
      foot={['retire defective', 'retire copied', 'rate by hand'].map((label) => (
        <Button key={label} variant="outline" size="xs">
          {label}
        </Button>
      ))}
    >
      <p className="text-body">
        A keeper has piles of bananas and h hours. Each hour she eats up to k bananas from one pile.
        Return the smallest integer k that finishes every pile within h hours.
      </p>
      <pre className="font-mono text-meta">{'def solve(piles: list[int], h: int) -> int: ...'}</pre>
    </RowDialog>
  </Resting>
)
