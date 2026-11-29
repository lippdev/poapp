import { describe, expect, it } from 'vitest'
import { buildProductGraph, getNotionSourceUrl, PRODUCT_GRAPH_LIMITS, type ProductGraphEdge, type ProductGraphRecord } from './graph'

function record(notion_id: string, kind = 'task', edited_at: string | null = '2026-10-02T12:30:00.000Z'): ProductGraphRecord {
  return { notion_id, kind, title: notion_id, source_url: null, edited_at, fields: {} }
}

function link(source_id: string, target_id: string, role: ProductGraphEdge['role'] = 'related'): ProductGraphEdge {
  return { source_id, target_id, role }
}

const records = [
  record('atlas', 'product'), record('nova', 'product'), record('task'), record('sibling'),
  record('spec', 'document', '2026-10-03T02:00:00.000+02:00'), record('deep', 'document', null), record('unrelated'),
]
const edges = [
  link('task', 'atlas', 'product'), link('atlas', 'sibling', 'product'),
  link('spec', 'task'), link('spec', 'sibling'), link('spec', 'deep'), link('deep', 'nova'),
  link('atlas', 'unrelated'), link('unrelated', 'nova', 'product'),
]

describe('buildProductGraph', () => {
  it('starts from explicit product relations in either direction, then follows related edges breadth-first', () => {
    const view = (depth: number) => buildProductGraph(records, edges, { productId: 'atlas', depth })
    const layers = (depth: number) => view(depth).nodes.map(({ record, depth }) => [record.notion_id, depth])
    expect(layers(0)).toEqual([['atlas', 0]])
    expect(layers(1)).toEqual([['atlas', 0], ['sibling', 1], ['task', 1]])
    expect(layers(2)).toEqual([['atlas', 0], ['sibling', 1], ['task', 1], ['spec', 2]])
    expect(layers(99)).toEqual([['atlas', 0], ['sibling', 1], ['task', 1], ['spec', 2], ['deep', 3]])
    expect(view(1).edges).toEqual([
      { ...link('atlas', 'sibling', 'product'), provenance: 'notion' },
      { ...link('task', 'atlas', 'product'), provenance: 'notion' },
    ])
  })

  it('applies entity and UTC date filters to visible nodes without exposing their filtered connections', () => {
    const { nodes, edges: visibleEdges } = buildProductGraph(records, edges, {
      productId: 'atlas', kind: 'document', depth: 3, editedFrom: '2026-10-03', editedTo: '2026-10-03',
    })
    expect(nodes.map(({ record }) => record.notion_id)).toEqual(['spec'])
    expect(visibleEdges).toEqual([])
    expect(buildProductGraph(records, edges, { editedTo: '2026-10-02' }).nodes.map(({ record }) => record.notion_id))
      .not.toContain('spec')
  })

  it('includes an entire UTC end date and excludes invalid or unknown timestamps when bounded', () => {
    const times = [
      record('first', 'task', '2026-10-01T00:00:00.000Z'),
      record('last', 'task', '2026-10-01T23:59:59.999Z'),
      record('next', 'task', '2026-10-02T00:00:00.000Z'),
      record('nil', 'task', null),
      record('invalid', 'task', 'invalid'),
    ]
    const matching = buildProductGraph(times, [], { editedFrom: '2026-10-01', editedTo: '2026-10-01' })
    expect(matching.nodes.map(({ record }) => record.notion_id)).toEqual(['first', 'last'])
    expect(buildProductGraph(times, [], { editedFrom: '2026-10-03', editedTo: '2026-10-01' }).nodes).toEqual([])
    expect(buildProductGraph(times, [], { editedTo: '2026-02-30' }).nodes).toEqual([])
  })

  it('does not expose inaccessible endpoints, suggestions, duplicates, or self loops', () => {
    const scope = [record('atlas', 'product'), record('visible'), record('not-a-member')]
    const allEdges = [
      link('visible', 'atlas', 'product'), link('visible', 'atlas', 'product'),
      link('atlas', 'hidden', 'product'), link('hidden', 'not-a-member'),
      { ...link('not-a-member', 'atlas', 'product'), provenance: 'suggestion' as const },
      link('atlas', 'atlas'),
    ]
    const graph = buildProductGraph([...scope, scope[1]], allEdges, { productId: 'atlas', depth: 4 })
    expect(graph.nodes.map(({ record }) => record.notion_id)).toEqual(['atlas', 'visible'])
    expect(graph.edges).toEqual([{ ...link('visible', 'atlas', 'product'), provenance: 'notion' }])
    expect(JSON.stringify(graph)).not.toContain('hidden')
    expect(buildProductGraph(scope, allEdges).edges).toEqual(graph.edges)
    for (const productId of ['hidden', 'visible']) {
      expect(buildProductGraph(scope, allEdges, { productId })).toEqual({ nodes: [], edges: [], truncated: false })
    }
  })

  it('caps nodes and edges deterministically and only returns edges between rendered nodes', () => {
    const many = [record('root', 'product'), ...Array.from({ length: 90 }, (_, index) => record(`t${index.toString().padStart(3, '0')}`))]
    const members = many.slice(1).map(row => link(row.notion_id, 'root', 'product'))
    const dense = many.slice(2).flatMap(row => [link('t000', row.notion_id), link('t001', row.notion_id)])
    const view = buildProductGraph(many, [...members, ...dense], { productId: 'root' })
    expect(view.nodes).toHaveLength(PRODUCT_GRAPH_LIMITS.nodes)
    expect(view.edges).toHaveLength(PRODUCT_GRAPH_LIMITS.edges)
    expect(view.truncated).toBe(true)
    expect(view.nodes[0].record.notion_id).toBe('root')
    const ids = new Set(view.nodes.map(({ record }) => record.notion_id))
    expect(view.edges.every(({ source_id, target_id }) => ids.has(source_id) && ids.has(target_id))).toBe(true)
    expect(buildProductGraph([...many].reverse(), [...members, ...dense].reverse(), { productId: 'root' })).toEqual(view)
  })

  it('reports truncation when links alone exceed the limit', () => {
    const rows = Array.from({ length: 13 }, (_, index) => record(String(index)))
    const links = rows.flatMap(row => rows.filter(other => other !== row).map(other => link(row.notion_id, other.notion_id)))
    const view = buildProductGraph(rows, links)
    expect(view.nodes).toHaveLength(13)
    expect(view.edges).toHaveLength(PRODUCT_GRAPH_LIMITS.edges)
    expect(view.truncated).toBe(true)
  })
})

describe('getNotionSourceUrl', () => {
  it.each(['https://www.notion.so/atlas', 'https://team.notion.site/Atlas', 'https://notion.com/p/123'])('allows %s', url => {
    expect(getNotionSourceUrl(url)).toBe(url)
  })

  it.each([null, 'javascript:alert(1)', 'http://notion.so/1', 'https://notion.so.attacker.example/x', 'https://evil@notion.so/x', 'https://notion.site:1234/x'])('does not expose %s as an external link', url => {
    expect(getNotionSourceUrl(url)).toBeNull()
  })
})
