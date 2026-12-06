import { BACK_TO_CARD, OF, RECALL_OPTIONAL, RECALL_TITLE, recallMenu, recallOptional, recallPlace } from '@climb/core'
import { Check, ChevronDown } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'

import { api, type Prompted } from '@/api/client'
import { useLoaded } from '@/api/useLoaded'
import { BackLink } from '@/components/BackLink'
import { WorkspaceHeader } from '@/components/CodingWorkspace'
import { Loaded } from '@/components/Loaded'
import { RecallScreen } from '@/components/RecallScreen'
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
    // the desk fits the page to the window; a phone's page scrolls
    <div className="flex min-h-dvh flex-none! flex-col lg:h-dvh">
      <WorkspaceHeader
        navigation={<BackToCard slug={slug} />}
        actions={prompt.data && <Place slug={slug} prompt={prompt.data} drawn={drawn} />}
      />
      <Loaded of={OF.recall} state={prompt}>
        {(prompt) => (
          <>
            <div className="flex shrink-0 flex-wrap items-baseline gap-3 px-4 pb-3">
              <h1 className="text-title font-semibold">{drawn ? RECALL_TITLE : prompt.title}</h1>
              {/* a card is covered without its optional form, so the page says which
                  kind this one is. Withheld on a drawn recall: a card carries at most
                  one optional template, and the tag would name the form asked for */}
              {!drawn && recallOptional(prompt) && <Tag>{RECALL_OPTIONAL}</Tag>}
            </div>
            <RecallScreen key={prompt.template_slug} slug={slug} prompt={prompt} />
          </>
        )}
      </Loaded>
    </div>
  )
}

function BackToCard({ slug }: { slug: string }) {
  return <BackLink to={`/algorithms/cards/${encodeURIComponent(slug)}`} label={BACK_TO_CARD} />
}

// which form of the card this is, and every form a press away, so the user
// switches without reading the card again. Plain on a drawn recall: the place
// and the menu's mark would name the form asked for
function Place({ slug, prompt, drawn }: { slug: string; prompt: Prompted; drawn: boolean }) {
  const place = recallPlace(prompt, drawn)
  if (drawn) return <span className="text-meta text-muted-foreground">{place}</span>
  const menu = recallMenu(prompt)
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm">
          {place}
          <ChevronDown />
        </Button>
      </DropdownMenuTrigger>
      {/* sized to the longest title, and never past the reading column */}
      <DropdownMenuContent
        align="end"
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
  )
}
