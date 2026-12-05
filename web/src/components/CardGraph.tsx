import { cardEdges, edgePaths, MAP_DIMS, orderedLayers } from '@climb/core'
import { useMemo } from 'react'

import type { ListedCard } from '@/api/client'
import { GraphView } from '@/components/GraphView'
import type { GraphNode } from '@/lib/graphLayout'
import { cardPath } from '@/lib/paths'

type GraphCard = Pick<ListedCard, 'slug' | 'title' | 'requires' | 'depth'> & {
  name: string
  statusLabel: string
}

function cardLayout(cards: GraphCard[]) {
  const bySlug = new Map(cards.map((c) => [c.slug, c]))
  const edges = cardEdges(cards).map((edge) => ({ ...edge, offset: 0 }))
  const adjacent = new Map(cards.map((card) => [card.slug, new Set<string>()]))
  for (const { from, to } of edges) {
    adjacent.get(from)!.add(to)
    adjacent.get(to)!.add(from)
  }

  // Lay out each connected group together, so unrelated branches never overlap.
  const seen = new Set<string>()
  const nodes: GraphNode[] = []
  const standalone = cards.filter((card) => !adjacent.get(card.slug)!.size)
  const { pad, col, row, nodeW, nodeH } = MAP_DIMS
  let width = 0
  let top = pad
  function place(c: GraphCard, x: number, y: number) {
    const requirements = c.requires.map((s) => bySlug.get(s)?.name ?? s)
    nodes.push({
      id: c.slug, x, y, href: cardPath(c.slug), title: c.name, detail: c.statusLabel, label: c.title,
      description: [c.statusLabel, requirements.length && `Builds on ${requirements.join(', ')}`].filter(Boolean).join('. ') || undefined,
    })
  }

  for (const card of cards) {
    if (seen.has(card.slug) || !adjacent.get(card.slug)!.size) continue
    const group = new Set([card.slug])
    for (const slug of group) {
      seen.add(slug)
      for (const neighbour of adjacent.get(slug)!) group.add(neighbour)
    }
    const layers = orderedLayers([...group], new Map([...group].map((slug) => [slug, bySlug.get(slug)!.depth])),
      edges.filter((edge) => group.has(edge.from)))
    const rows = Math.max(...layers.map((layer) => layer.length))
    layers.forEach((layer, column) => {
      layer.forEach((slug, index) => {
        place(bySlug.get(slug)!, pad + col * column, top + row * (index + (rows - layer.length) / 2))
      })
    })
    width = Math.max(width, 2 * pad + (layers.length - 1) * col + nodeW)
    top += (rows - 1) * row + nodeH + 2 * pad
  }
  if (standalone.length) {
    const columns = Math.min(3, standalone.length)
    standalone.forEach((card, i) => place(card, pad + col * (i % columns), top + row * Math.floor(i / columns)))
    width = Math.max(width, 2 * pad + (columns - 1) * col + nodeW)
    top += (Math.ceil(standalone.length / columns) - 1) * row + nodeH + 2 * pad
  }
  const paths = edgePaths({ nodes: nodes.map((n) => ({ ...n, sub: n.id })), clusters: [], edges })
  return { nodes, paths, width, height: top - pad }
}

export function CardGraph({ cards }: { cards: GraphCard[] }) {
  const graph = useMemo(() => cardLayout(cards), [cards])
  return (
    <GraphView {...graph} label="Card prerequisite graph" controls={graph.paths.length > 0 && (
      <p className="mr-auto text-meta text-muted-foreground">Arrows point to cards that build on a technique.</p>
    )} />
  )
}
