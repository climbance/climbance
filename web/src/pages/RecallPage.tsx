import {
  BACK_TO_CARD,
  HINT_NAMES,
  HINTS,
  hintTaken,
  nextHint,
  RECALL_ANOTHER,
  RECALL_FORM,
  RECALL_OPTIONAL,
  RECALL_TITLE,
  RECALL_TRIGGER,
  recallBlank,
  RECALLING,
  recallNote,
  recallOptional,
  recallRefused,
  recallView,
  REVEAL_FORM,
  runLabel,
  takeHint,
  OF,
  SUBMIT_KEYS,
  recallMenu,
  requestHint,
  revealForm,
  runRecall,
} from '@climb/core'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { api, type Hint, type Named, type RecallAttempt } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { PythonCode, RevealPress } from '@/components/PythonCode'
import { ErrorLine } from '@/components/ErrorLine'
import { CodeEditor } from '@/components/CodeEditor'
import { Loaded } from '@/components/Loaded'
import { Markdown } from '@/components/Markdown'
import { BackLink } from '@/components/BackLink'
import { WorkspaceColumns, WorkspaceEditor, WorkspaceHeader } from '@/components/CodingWorkspace'
import { Panel, PanelFrame, PanelStrip } from '@/components/Panel'
import { CaseStrip } from '@/components/Verdict'
import { Tag } from '@/components/Tag'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

// the path names no template, so the trainer draws one and sends the browser
// to it: a reload then asks for the same form
export function DrawnRecallPage() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const prompt = useLoaded(
    (signal) => api.GET('/api/cards/{slug}/recall', { params: { path: { slug } }, signal }),
    `recall:${slug}`,
  )
  const drew = prompt.data?.template_slug

  useEffect(() => {
    if (drew === undefined) return
    const card = encodeURIComponent(slug)
    // `drawn` keeps the title withheld: the trainer chose the form, and
    // naming it would answer half the question before a line is typed
    navigate(`/algorithms/cards/${card}/recall/${encodeURIComponent(drew)}?drawn=1`, {
      replace: true,
    })
  }, [drew, navigate, slug])

  return (
    <div className="flex flex-col">
      <WorkspaceHeader navigation={<BackToCard slug={slug} />} title={RECALL_TITLE} />
      <div className="p-4">
        <Loaded of={OF.recall} state={prompt}>
          {() => null}
        </Loaded>
      </div>
    </div>
  )
}

export function RecallPage() {
  const { slug = '', template = '' } = useParams()
  const [search] = useSearchParams()
  // the trainer drew this form, so its title is the first hint rather than
  // the page's own heading
  const drawn = search.get('drawn') === '1'
  const prompt = useLoaded(
    (signal) =>
      api.GET('/api/cards/{slug}/recall/{template_slug}', {
        params: { path: { slug, template_slug: template } },
        signal,
      }),
    `recall:${slug}:${template}`,
  )

  return (
    <div className="flex flex-col">
      <WorkspaceHeader
        navigation={<BackToCard slug={slug} />}
        title={drawn ? RECALL_TITLE : (prompt.data?.title ?? RECALL_TITLE)}
        // a card is covered without its optional form, so the page says which
        // kind this one is. Withheld on a drawn recall: a card carries at most
        // one optional template, and the badge would name the form asked for
        actions={!drawn && recallOptional(prompt.data) && <Tag>{RECALL_OPTIONAL}</Tag>}
      />
      <Loaded of={OF.recall} state={prompt}>
        {(prompt) => (
          <Trainer
            key={prompt.template_slug}
            slug={slug}
            templateSlug={prompt.template_slug}
            trigger={prompt.trigger}
            signature={prompt.signature}
            checkOpens={prompt.check_opens ?? null}
            head={
              <>
                {/* withheld while the trainer drew the form: a marked title
                    names the one this attempt asks for */}
                {!drawn && (
                  <Templates
                    slug={slug}
                    current={prompt.template_slug}
                    templates={prompt.templates}
                  />
                )}
                <p className="text-meta text-muted-foreground">{recallNote(drawn)}</p>
              </>
            }
          />
        )}
      </Loaded>
    </div>
  )
}

function BackToCard({ slug }: { slug: string }) {
  return <BackLink to={`/algorithms/cards/${encodeURIComponent(slug)}`} label={BACK_TO_CARD} />
}

// every form the card teaches, so the user switches without reading the card
// again. A menu rather than a row of titles: six of them wrapped over four
// lines and pushed the prompt itself off the first screen
function Templates({
  slug,
  current,
  templates,
}: {
  slug: string
  current: string
  templates: Named[]
}) {
  // which form is recalled, and each one the menu offers, as core names them
  const menu = recallMenu({ templates, template_slug: current })

  return (
    <div className="flex flex-wrap items-center gap-2 text-meta text-muted-foreground">
      {RECALLING}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm">
            {menu.here}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        {/* the copy sizes a menu to its trigger, which clipped the longer
            titles: this one sizes to them, and never past the reading column */}
        <DropdownMenuContent
          align="start"
          className="w-auto min-w-(--radix-dropdown-menu-trigger-width) max-w-[min(90vw,var(--container-form))]"
        >
          {menu.items.map((one) =>
            one.enabled ? (
              <DropdownMenuItem key={one.slug} asChild>
                <Link
                  to={`/algorithms/cards/${encodeURIComponent(slug)}/recall/${encodeURIComponent(one.slug)}`}
                  aria-current={one.current ? 'true' : undefined}
                >
                  <Check className={cn(!one.current && 'invisible')} />
                  <span className="flex-1 whitespace-nowrap">{one.title}</span>
                  {one.note && <span className="text-muted-foreground">{one.note}</span>}
                </Link>
              </DropdownMenuItem>
            ) : (
              // named and never asked for: no case checks a reproduction of it
              <DropdownMenuItem key={one.slug} disabled>
                <Check className="invisible" />
                <span className="flex-1 whitespace-nowrap">{one.title}</span>
                <span className="text-muted-foreground">{one.note}</span>
              </DropdownMenuItem>
            ),
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

type Props = {
  slug: string
  templateSlug: string
  trigger: string
  signature: string
  checkOpens: string | null
  head: ReactNode
}

function Trainer({ slug, templateSlug, trigger, signature, checkOpens, head }: Props) {
  const blank = recallBlank(signature)
  const code = useRef(blank)
  const [taken, setTaken] = useState<{ hint: Hint; text: string }[]>([])
  const [running, setRunning] = useState(false)
  const [ran, setRan] = useState<RecallAttempt | null>(null)
  const [refused, setRefused] = useState<string | null>(null)
  const next = nextHint(taken.map((one) => one.hint))

  // one hint per request, so the page holds nothing it was not given
  async function hint() {
    if (next === null) return
    const got = await requestHint(api, slug, templateSlug, next)
    if (got.ok) setTaken([...taken, got.value])
    else setRefused(got.refused)
  }

  async function run() {
    setRunning(true)
    setRefused(null)
    const out = await runRecall(
      api,
      slug,
      templateSlug,
      code.current,
      taken.map((one) => one.hint),
    )
    if (out.ok) setRan(out.value)
    else setRefused(out.refused)
    setRunning(false)
  }

  if (ran !== null)
    return <Ran ran={ran} slug={slug} templateSlug={templateSlug} checkOpens={checkOpens} />

  return (
    <WorkspaceColumns labels={['Recall', 'Code']}>
      <section className="min-w-0 space-y-section">
        {head}
        <Panel>
          <p className="text-meta text-muted-foreground">{RECALL_TRIGGER}</p>
          <p>{trigger}</p>
        </Panel>

        {taken.map((one) => (
          <PanelFrame key={one.hint}>
            <PanelStrip>
              <span className="text-meta text-muted-foreground">{hintTaken(one.hint)}</span>
            </PanelStrip>
            <div className="px-4 py-3">
              {one.hint === 'form' ? (
                <PythonCode code={one.text} />
              ) : (
                <Markdown>{one.text}</Markdown>
              )}
            </div>
          </PanelFrame>
        ))}
      </section>

      <WorkspaceEditor
        editor={
          // the signature, and the file otherwise blank: `cli/generation/test-cases.md` gives why
          // the parameter order is stated rather than inferred
          <CodeEditor
            initial={() => code.current}
            onChange={(typed) => (code.current = typed)}
            onSubmit={run}
          />
        }
        footer={
          <>
            <Button onClick={run} disabled={running}>
              {runLabel(running)}
            </Button>
            <span className="text-meta text-muted-foreground">{SUBMIT_KEYS}</span>
            {/* the ladder, so the reader sees what a hint costs before taking
                it: each one answers more of the question than the last */}
            <span className="ml-auto flex items-center gap-2 text-meta text-muted-foreground">
              {HINTS.map((one) => (
                <span
                  key={one}
                  className={cn(taken.some((each) => each.hint === one) && 'line-through')}
                >
                  {HINT_NAMES[one]}
                </span>
              ))}
              {next !== null && (
                <Button variant="outline" size="sm" onClick={hint}>
                  {takeHint(next)}
                </Button>
              )}
            </span>
          </>
        }
      >
        {refused && <ErrorLine>{recallRefused(refused)}</ErrorLine>}
      </WorkspaceEditor>
    </WorkspaceColumns>
  )
}

// a hinted pass is a pass with its hints, which the record keeps
// the verdict, and the form on a press: a user who failed to recall a form
// learns which form it was and decides whether to read it
function Ran({
  ran,
  slug,
  templateSlug,
  checkOpens,
}: {
  ran: RecallAttempt
  slug: string
  templateSlug: string
  checkOpens: string | null
}) {
  const [form, setForm] = useState<string | null>(null)

  async function reveal() {
    setForm(await revealForm(api, slug, templateSlug))
  }

  const view = recallView(ran, checkOpens)

  return (
    <WorkspaceColumns labels={['Result', RECALL_FORM]}>
      <div className="min-w-0 space-y-section">
        <Panel>
          <p
            className={cn(
              'font-medium',
              view.recalled ? 'text-verdict-passed' : 'text-verdict-wrong',
            )}
          >
            {view.verdict}
          </p>
          {view.failures && <p className="text-meta text-muted-foreground">{view.failures}</p>}
          <CaseStrip results={ran.results ?? []} />
          {/* a hinted pass is a pass with its hints, which the record keeps */}
          <p className="text-meta text-muted-foreground">{view.hints}</p>
          {view.early && <p className="text-meta text-muted-foreground">{view.early}</p>}
        </Panel>

        <div className="flex flex-wrap items-center gap-stack">
          <Button asChild>
            <Link to={`/algorithms/cards/${encodeURIComponent(slug)}/recall`}>
              {RECALL_ANOTHER}
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/algorithms/cards/${encodeURIComponent(slug)}`}>{BACK_TO_CARD}</Link>
          </Button>
        </div>
      </div>

      {/* the form on a press: a user who failed to recall it learns which form
          it was and decides whether to read it */}
      <section className="min-w-0 space-y-stack">
        {form === null ? (
          <RevealPress label={REVEAL_FORM} onReveal={() => void reveal()} />
        ) : (
          <PythonCode code={form} />
        )}
      </section>
    </WorkspaceColumns>
  )
}
