import { MAP_DIMS, type ClusterBox, type EdgePath } from '@climb/core'

export type GraphNode = {
  id: string
  x: number
  y: number
  title: string
  detail: string
  topic?: string
  label?: string
  description?: string
  href?: string
}

export type GraphDrawing = {
  width: number
  height: number
  nodes: GraphNode[]
  paths: EdgePath[]
  clusters?: (ClusterBox & { title: string })[]
}

// Wide Knowledge maps can span thousands of pixels. Stack their topic groups
// and place each prerequisite layer on a new row at the available width.
export function fitGraphColumns(drawing: GraphDrawing, width: number): GraphDrawing {
  if (!drawing.clusters?.length || width >= drawing.width || width <= 0) return drawing

  const { pad, header, row, col, nodeW, nodeH } = MAP_DIMS
  const gutter = 40
  const groupWidth = width - gutter - pad
  const columns = Math.max(1, 1 + Math.floor((groupWidth - 2 * pad - nodeW) / col))
  const nodes: GraphNode[] = []
  let top = pad

  const clusters = drawing.clusters.map((cluster) => {
    const members = drawing.nodes.filter((n) => n.topic === cluster.topic)
    const levels = [...new Set(members.map((n) => n.x))].sort((a, b) => a - b)
    let y = top + pad + header
    for (const level of levels) {
      const layer = members.filter((n) => n.x === level).sort((a, b) => a.y - b.y)
      layer.forEach((node, i) => {
        const count = Math.min(columns, layer.length - Math.floor(i / columns) * columns)
        const left = gutter + (groupWidth - nodeW - (count - 1) * col) / 2
        nodes.push({ ...node, x: left + (i % columns) * col, y: y + Math.floor(i / columns) * row })
      })
      y += Math.ceil(layer.length / columns) * row
    }
    const box = { ...cluster, x: gutter, y: top, w: groupWidth, h: y - top - row + nodeH + pad }
    top += box.h + MAP_DIMS.gapY
    return box
  })

  const byId = new Map(nodes.map((n) => [n.id, n]))
  const boxes = new Map(clusters.map((c, i) => [`cluster:${c.topic}`, { ...c, lane: pad + i * (gutter - 2 * pad) / clusters.length }]))
  const paths = drawing.paths.map((path) => {
    const start = boxes.get(path.edge.from)
    const end = boxes.get(path.edge.to)
    if (start && end) {
      return { ...path, d: `M${gutter},${start.y + header / 2} H${start.lane} V${end.y + header / 2} H${gutter}` }
    }
    const a = byId.get(path.edge.from)!
    const b = byId.get(path.edge.to)!
    const x1 = a.x + nodeW / 2
    const x2 = b.x + nodeW / 2
    const y1 = a.y + nodeH
    const mid = (y1 + b.y) / 2
    return { ...path, d: `M${x1},${y1} C${x1},${mid} ${x2},${mid} ${x2},${b.y}` }
  })
  return { width, height: top - MAP_DIMS.gapY + pad, clusters, nodes, paths }
}
