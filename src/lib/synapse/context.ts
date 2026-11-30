import type { EntityKind, SynapseRecord } from './entities'

export interface ContextEdge {
  source_id: string
  target_id: string
  role: 'product' | 'related'
}

export interface RecordFilters {
  kinds?: readonly EntityKind[]
  productId?: string
  query?: string
}

export const ENTITY_LABEL: Record<EntityKind, string> = {
  product: 'Produto', meeting: 'Reunião', memory: 'Memória', discovery: 'Descoberta',
  feedback: 'Feedback', user_story: 'História de usuário', task: 'Tarefa', decision: 'Decisão',
  stakeholder: 'Parte interessada', acceptance_criterion: 'Critério de aceitação',
}

export function listRecords(records: SynapseRecord[], edges: ContextEdge[], filter: RecordFilters = {}) {
  const related = new Set<string>()
  if (filter.productId) {
    related.add(filter.productId)
    for (const edge of edges) {
      if (edge.role !== 'product') continue
      if (edge.source_id === filter.productId) related.add(edge.target_id)
      if (edge.target_id === filter.productId) related.add(edge.source_id)
    }
  }
  const terms = filter.query?.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean) ?? []
  return records.filter(record => {
    if (filter.kinds && !filter.kinds.includes(record.kind)) return false
    if (filter.productId && !related.has(record.notion_id)) return false
    if (!terms.length) return true
    const text = [record.title, ...Object.values(record.fields)].join(' ').toLocaleLowerCase()
    return terms.every(term => text.includes(term))
  })
}

export function selectWorkspaceProduct(records: SynapseRecord[], productId?: string) {
  return records.find(record => record.kind === 'product' && record.notion_id === productId)?.notion_id
}

export function getProductContext(records: SynapseRecord[], edges: ContextEdge[], productId: string) {
  const product = records.find(record => record.notion_id === productId && record.kind === 'product')
  if (!product) return null
  const linked = new Set<string>()
  for (const edge of edges) {
    if (edge.source_id === productId) linked.add(edge.target_id)
    if (edge.target_id === productId) linked.add(edge.source_id)
  }
  const related = records.filter(record => record.notion_id !== productId && linked.has(record.notion_id))
  return { product, related }
}
