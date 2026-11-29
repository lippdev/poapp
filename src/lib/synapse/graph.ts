export type ProductGraphRecord = {
  notion_id: string
  kind: string
  title: string
  source_url: string | null
  edited_at: string | null
  fields: unknown
}

type ProductGraphRelation = {
  source_id: string
  target_id: string
  role: 'product' | 'related'
}

export type ProductGraphEdge = ProductGraphRelation & ({ provenance?: 'notion' } | { provenance: 'suggestion' })
type NotionEdge = ProductGraphRelation & { provenance: 'notion' }

export type ProductGraphFilters = {
  productId?: string
  kind?: string
  editedFrom?: string
  editedTo?: string
  depth?: number
}

export const PRODUCT_GRAPH_LIMITS = { nodes: 60, edges: 120, depth: 4, defaultDepth: 2 } as const
const DAY_MS = 86_400_000

function dateStart(day: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return Number.NaN
  const time = Date.parse(`${day}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day ? time : Number.NaN
}

export function getNotionSourceUrl(value: string | null): string | null {
  if (!value) return null
  try {
    const url = new URL(value)
    if (url.protocol === 'https:' && !url.port && !url.username && !url.password
      && /(^|\.)notion\.(so|site|com)$/.test(url.hostname)) return url.href
  } catch {
    return null
  }
  return null
}

/**
 * Only pass RLS-visible records and their relations. A product limits the first
 * hop to explicit membership, then allows related records up to the depth limit.
 * Entity and UTC date filters affect visibility, not which records BFS can reach.
 */
export function buildProductGraph(
  records: readonly ProductGraphRecord[],
  edges: readonly ProductGraphEdge[],
  { productId, kind, editedFrom, editedTo, depth = PRODUCT_GRAPH_LIMITS.defaultDepth }: ProductGraphFilters = {},
): { nodes: { record: ProductGraphRecord; depth: number }[]; edges: NotionEdge[]; truncated: boolean } {
  const byId = new Map(records.map(record => [record.notion_id, record]))
  const from = editedFrom ? dateStart(editedFrom) : -Infinity
  const until = editedTo ? dateStart(editedTo) + DAY_MS : Infinity
  if ((productId && byId.get(productId)?.kind !== 'product') || !(from < until)) {
    return { nodes: [], edges: [], truncated: false }
  }

  const relations = new Map<string, NotionEdge>()
  const neighbors = new Map<string, { id: string; role: ProductGraphEdge['role'] }[]>()
  for (const { source_id, target_id, role, provenance } of edges) {
    if ((provenance !== undefined && provenance !== 'notion') || source_id === target_id
      || !byId.has(source_id) || !byId.has(target_id)) continue
    const key = JSON.stringify([source_id, target_id, role])
    if (relations.has(key)) continue
    relations.set(key, { source_id, target_id, role, provenance: 'notion' })
    if (!productId) continue
    for (const [id, other] of [[source_id, target_id], [target_id, source_id]]) {
      if (!neighbors.has(id)) neighbors.set(id, [])
      neighbors.get(id)!.push({ id: other, role })
    }
  }

  const distances = new Map<string, number>()
  if (productId) {
    const maxDepth = Number.isFinite(depth)
      ? Math.min(PRODUCT_GRAPH_LIMITS.depth, Math.max(0, Math.floor(depth)))
      : PRODUCT_GRAPH_LIMITS.defaultDepth
    const queue = [productId]
    distances.set(productId, 0)
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i]
      const distance = distances.get(current)!
      if (distance >= maxDepth) break
      for (const { id, role } of neighbors.get(current) ?? []) {
        if (role !== (distance === 0 ? 'product' : 'related') || distances.has(id) || byId.get(id)?.kind === 'product') continue
        distances.set(id, distance + 1)
        queue.push(id)
      }
    }
  }

  const matches = [...byId.values()].flatMap(record => {
    const distance = productId ? distances.get(record.notion_id) : 0
    if (distance === undefined || (kind && record.kind !== kind)) return []
    if (editedFrom || editedTo) {
      const edited = record.edited_at ? Date.parse(record.edited_at) : Number.NaN
      if (!(edited >= from && edited < until)) return []
    }
    return [{ record, depth: distance }]
  }).sort((a, b) => a.depth - b.depth
    || Number(b.record.kind === 'product') - Number(a.record.kind === 'product')
    || a.record.title.localeCompare(b.record.title, 'en')
    || a.record.notion_id.localeCompare(b.record.notion_id, 'en'))
  const nodes = matches.slice(0, PRODUCT_GRAPH_LIMITS.nodes)
  const positions = new Map(nodes.map(({ record }, i) => [record.notion_id, i]))
  const visibleEdges = [...relations.values()]
    .filter(({ source_id, target_id }) => positions.has(source_id) && positions.has(target_id))
    .sort((a, b) => Number(b.role === 'product') - Number(a.role === 'product')
      || positions.get(a.source_id)! - positions.get(b.source_id)!
      || positions.get(a.target_id)! - positions.get(b.target_id)!)

  return {
    nodes,
    edges: visibleEdges.slice(0, PRODUCT_GRAPH_LIMITS.edges),
    truncated: matches.length > nodes.length || visibleEdges.length > PRODUCT_GRAPH_LIMITS.edges,
  }
}
