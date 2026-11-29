import { describe, expect, it } from 'vitest'
import { getProductContext, listRecords, selectWorkspaceProduct, type ContextEdge } from './context'
import type { SynapseRecord } from './entities'

function record(notion_id: string, kind: SynapseRecord['kind'], title: string): SynapseRecord {
  return { notion_id, kind, title, source_url: 'https://www.notion.so/test', edited_at: '2026-11-28T00:00:00Z', fields: {} }
}

const product = record('product', 'product', 'Payments')
const memory = record('memory', 'memory', 'Offline research')
const task = record('task', 'task', 'Shipping checklist')
const records = [product, memory, task]
const edges: ContextEdge[] = [
  { role: 'product', source_id: 'memory', target_id: 'product' },
  { role: 'related', source_id: 'task', target_id: 'product' },
  { role: 'product', source_id: 'outside-workspace', target_id: 'product' },
]

describe('Product context projection', () => {
  it('uses only authorized direct context while product filtering requires the product role', () => {
    expect(getProductContext(records, edges, 'product')).toEqual({ product, related: [memory, task] })
    expect(getProductContext([memory], edges, 'product')).toBeNull()
    expect(listRecords(records, edges, { productId: 'product', kinds: ['task'] })).toEqual([])
  })

  it('drops a stale product filter after switching the workspace or losing access', () => {
    const other = record('other-product', 'product', 'Shipping')
    expect(selectWorkspaceProduct(records, product.notion_id)).toBe(product.notion_id)
    expect(selectWorkspaceProduct([other], product.notion_id)).toBeUndefined()
    expect(selectWorkspaceProduct([memory], memory.notion_id)).toBeUndefined()
    expect(listRecords([other], [], { productId: selectWorkspaceProduct([other], product.notion_id) })).toEqual([other])
  })

  it('searches titles and mapped fields without inventing unapproved data', () => {
    const rich = { ...task, fields: { summary: 'Use an offline queue' } }
    expect(listRecords([memory, rich], edges, { query: ' SHIPPING   offline ' })).toEqual([rich])
    expect(listRecords([memory, rich], edges, { query: 'another workspace' })).toEqual([])
  })
})
