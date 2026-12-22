import {
  knowledgeModuleSegment,
  knowledgeModuleSlug,
  ALGORITHMS_MENU,
  SECTION_AI_ENGINEERING,
  SECTION_ALGORITHMS,
  SECTION_KNOWLEDGE,
} from '@climb/core'

import type { Feature } from '@/api/client'
import { AI_ENGINEERING } from '@/lib/features'

export type Tab = { label: string; href: string }

export const LAB_PATH = `${AI_ENGINEERING}/lab`

// the main sections; `tabs` is null where the tabs come from the content
export const SECTIONS: {
  label: string
  to: string
  tabs: readonly Tab[] | null
  owns: (path: string) => boolean
  // shown to a user this feature answers: `api/sign-in.md`
  feature?: Feature
}[] = [
  {
    label: SECTION_AI_ENGINEERING,
    to: AI_ENGINEERING,
    tabs: [],
    owns: (path) => path === AI_ENGINEERING || path.startsWith(`${AI_ENGINEERING}/`),
    feature: 'lab',
  },
  {
    label: SECTION_ALGORITHMS,
    to: ALGORITHMS_MENU[0].href,
    tabs: ALGORITHMS_MENU,
    owns: (path) => path === '/algorithms' || path.startsWith('/algorithms/'),
  },
  {
    label: SECTION_KNOWLEDGE,
    to: '/knowledge',
    tabs: null,
    owns: (path) => path === '/knowledge' || path.startsWith('/knowledge/'),
  },
]

export function sectionOf(pathname: string) {
  return SECTIONS.find(({ owns }) => owns(pathname))
}

// the tab a page sits under: the longest tab path the page's path starts with,
// so a card marks Cards and a drill its section's Overview
export function markedTab(pathname: string, tabs: readonly Tab[]): Tab | undefined {
  const path = moduleSpelled(pathname)
  return tabs
    .filter(({ href }) => path === href || path.startsWith(`${href}/`))
    .reduce<Tab | undefined>(
      (best, tab) => (best && best.href.length >= tab.href.length ? best : tab),
      undefined,
    )
}

// a module named by its slug, as `/knowledge/py`, spelled as its tab links it,
// `/knowledge/python`, so its pages mark the module and not the Overview
function moduleSpelled(pathname: string): string {
  const [, root, segment, ...rest] = pathname.split('/')
  if (root !== 'knowledge' || !segment) return pathname
  return ['', root, knowledgeModuleSegment(knowledgeModuleSlug(segment)), ...rest].join('/')
}

// the breadcrumb over a detail page's title: its section and the tab it sits
// under. A tab's own page carries none, since the sidebar marks it
export function crumbsOf(pathname: string): Tab[] | undefined {
  const section = sectionOf(pathname)
  const tab = section?.tabs && markedTab(pathname, section.tabs)
  return section && tab && tab.href !== pathname
    ? [{ label: section.label, href: section.to }, tab]
    : undefined
}

// a back link to the tab the sidebar already marks repeats it
export function backRepeatsTab(pathname: string, to: string): boolean {
  const tabs = sectionOf(pathname)?.tabs
  return tabs !== undefined && tabs !== null && markedTab(pathname, tabs)?.href === to
}
