# Building with Climbance

Climbance is a platform where engineers practise algorithms in Python and keep
what they learn: problems, sittings, verdicts, cards, templates and knowledge
modules. These components are the web app's own: shadcn/ui over Radix,
restyled to Material 3 through tokens, set in Geist and Geist Mono.

## Setup

- Wrap every tree in `<MemoryRouter>` (on `window.Climbance`). PageHeader,
  PickRow and BackLink render router links and throw outside a router.
- Put the page on the ground colour: the outer element carries
  `bg-background text-foreground`. Panels (`Panel`, `PickPanel`, `PageSection`
  with `body="rows"`) are `bg-card`, which is white in light. On a white page a
  panel shows no edge.
- Dark mode is `data-theme="dark"` on `<html>`. Every colour token carries both
  schemes, so nothing else changes.

```jsx
const { MemoryRouter, PageHeader, PageSection, PickPanel, PickRow, Tag, Button } = window.Climbance
<MemoryRouter>
  <div className="min-h-screen bg-background text-foreground p-gutter">
    <div className="mx-auto max-w-content space-y-section">
      <PageHeader title="Problems" note="Every problem the engine wrote, with its techniques." />
      <PageSection id="ladder" title="The ladder" count={2} body="rows">
        <PickPanel>
          <PickRow to="/p/1" title="Smallest feasible speed" badge={<Tag>Medium</Tag>}
            stats={[{ label: 'attempts', value: 2 }, { label: 'solved', value: '1/2' }]} />
          <PickRow to="/p/2" title="Next warmer day" stats={[{ label: 'attempts', value: 0 }]} />
        </PickPanel>
      </PageSection>
      <Button>Start the sitting</Button>
    </div>
  </div>
</MemoryRouter>
```

## Styling: Tailwind utilities on the tokens

Style your own layout with Tailwind classes named by the tokens. Never set a
raw colour, size or font: the tokens are the only place those are defined.

| Family | Classes |
|---|---|
| Type role | `text-display` (page title), `text-headline` (section), `text-title`, `text-heading`, `text-body`, `text-meta`, `text-micro`, `text-code`, `text-code-inline`; `font-mono` for code; `eyebrow` for the small-caps label over a title |
| Surface | `bg-background` (page), `bg-card` (panel), `bg-muted`, `bg-accent`, `bg-secondary`, `bg-primary-container` (a table head, a panel strip), `bg-brand-wash` |
| Text colour | `text-foreground`, `text-muted-foreground`, `text-primary`, `text-on-primary-container`, `text-destructive`, `text-brand` |
| Outcome | `text-verdict-passed`, `text-verdict-wrong`, `text-verdict-timeout`, `text-verdict-crashed` (and `bg-`) |
| Rhythm | `space-y-section` between sections, `space-y-stack` / `gap-stack` inside one, `p-gutter` / `px-gutter` for page padding; the 0.25rem scale (`gap-2`, `p-4`) inside a component |
| Width | `max-w-content` (a page), `max-w-reading` (prose), `max-w-measure`, `max-w-form` |
| Radius | `rounded-sm` … `rounded-4xl`, derived from one base; `rounded-lg` for a panel |

The stylesheet is compiled, so only classes it contains apply. The token
families above, the sizing scale (`w-`/`h-` 4 to 96) and common layout
utilities are all present. Check an unusual class against
`components/bundle.css` before relying on it.

## Choosing components

- Every press is a `Button`: `default` for the page's one act, `secondary` or
  `outline` for a second way in, `ghost` for a quiet control, `link` for a
  technique name. Never hand-style a `<button>`.
- A list of things to pick is `PickPanel` holding `PickRow`s; counts in a panel
  are `Panel` > `Stats` > `Stat`; a page opens with `PageHeader` and is split
  by `PageSection`.
- Code is `PythonCode` (highlighted, wraps under its indent) or `PlainCode`;
  authored prose is `Markdown`. Never a bare `<pre>`.
- A submission's result is `Verdict`, and a row of case outcomes is
  `CaseStrip`.

## Where the truth lives

- `components/<Name>/README.md`: each component's props and examples.
- `components/index.d.ts`: every component's types.
- `tokens.css`, `tokens.json`, `components/bundle.css`: the tokens and the
  compiled stylesheet.
