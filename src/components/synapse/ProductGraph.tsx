'use client'

import { useId, useMemo, useState } from 'react'
import ReactFlow, { Background, BackgroundVariant, Controls, Handle, Position, type Edge, type Node, type NodeProps } from 'reactflow'
import { ExternalLink } from 'lucide-react'
import 'reactflow/dist/style.css'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import {
  buildProductGraph, getNotionSourceUrl, PRODUCT_GRAPH_LIMITS,
  type ProductGraphEdge, type ProductGraphFilters, type ProductGraphRecord,
} from '@/lib/synapse/graph'

type ProductGraphProps = {
  records: readonly ProductGraphRecord[]
  edges: readonly ProductGraphEdge[]
}
type CardData = { title: string; kind: string; href: string | null }

const GOLD = 'var(--synapse-gold, #b8955a)'
const GRAY = 'var(--muted-foreground)'
const FILTER_CLASS = 'h-9 min-w-0 w-full rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 text-sm text-[var(--foreground)] outline-offset-2 focus-visible:outline-2 focus-visible:outline-[var(--ring)] disabled:opacity-50'
const LABEL_CLASS = 'flex min-w-0 max-w-full flex-col gap-1.5 text-xs font-medium text-[var(--muted-foreground)]'
const CONTROLS_CLASS = [
  'flex overflow-hidden rounded-md border border-[var(--border)] sm:flex-col',
  '[&>button]:box-border! [&>button]:size-11! sm:[&>button]:size-7! [&>button]:border-[var(--border)]!',
  '[&>button]:bg-[var(--card)]! [&>button]:fill-[var(--foreground)]! [&>button:hover]:bg-[var(--muted)]!',
  '[&>button:focus-visible]:outline-2 [&>button:focus-visible]:-outline-offset-2 [&>button:focus-visible]:outline-[var(--ring)]',
].join(' ')
const HANDLE_STYLE = { opacity: 0, pointerEvents: 'none' } as const
const FIT_OPTIONS = { padding: 0.18, maxZoom: 1.25 }

function kindLabel(kind: string) {
  return kind.replace(/[_-]/g, ' ').replace(/^./, letter => letter.toUpperCase())
}

function NotionNode({ data: { title, kind, href } }: NodeProps<CardData>) {
  return (
    <div
      className="w-52 rounded-lg border border-l-[3px] bg-[var(--card)] px-3 py-2.5 text-[var(--card-foreground)] shadow-sm"
      style={{ borderColor: 'var(--border)', borderLeftColor: kind === 'product' ? GOLD : GRAY }}
    >
      <Handle id="top" type="target" position={Position.Top} isConnectable={false} style={HANDLE_STYLE} />
      <Handle id="bottom" type="target" position={Position.Bottom} isConnectable={false} style={HANDLE_STYLE} />
      <span className="block truncate text-[11px] font-medium text-[var(--muted-foreground)]">{kindLabel(kind)} · Notion</span>
      {href ? (
        <a
          aria-label={`Open ${title} in Notion (new tab)`}
          className="nodrag nopan pointer-events-auto mt-1 flex items-center gap-1.5 rounded-sm text-sm font-semibold outline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--ring)]"
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          title={title}
        >
          <span className="min-w-0 truncate">{title}</span>
          <ExternalLink size={12} className="shrink-0 text-[var(--muted-foreground)]" aria-hidden />
        </a>
      ) : (
        <span title={title} className="mt-1 block truncate text-sm font-semibold">{title}</span>
      )}
      <Handle id="top" type="source" position={Position.Top} isConnectable={false} style={HANDLE_STYLE} />
      <Handle id="bottom" type="source" position={Position.Bottom} isConnectable={false} style={HANDLE_STYLE} />
    </div>
  )
}

const NODE_TYPES = { notion: NotionNode }

function layoutGraph(view: ReturnType<typeof buildProductGraph>, hasProductFilter: boolean, maxColumns: number) {
  const rows = new Map<number, typeof view.nodes>()
  for (const node of view.nodes) {
    const layer = hasProductFilter ? node.depth : Number(node.record.kind !== 'product')
    const row = rows.get(layer)
    if (row) row.push(node)
    else rows.set(layer, [node])
  }

  let nextY = 0
  const nodes: Node<CardData>[] = []
  for (const row of rows.values()) {
    const columns = Math.min(maxColumns, row.length)
    for (const [index, { record }] of row.entries()) {
      const rowSize = Math.min(columns, row.length - Math.floor(index / columns) * columns)
      nodes.push({
        id: record.notion_id,
        type: 'notion',
        position: { x: (index % columns - (rowSize - 1) / 2) * 240, y: nextY + Math.floor(index / columns) * 128 },
        data: { title: record.title || 'Untitled', kind: record.kind, href: getNotionSourceUrl(record.source_url) },
      })
    }
    nextY += Math.ceil(row.length / columns) * 128
  }

  const nodeById = new Map(nodes.map(node => [node.id, node]))
  const edges = view.edges.map(({ source_id, target_id, role }) => {
    const source = nodeById.get(source_id)!
    const target = nodeById.get(target_id)!
    const goesDown = target.position.y >= source.position.y
    const label = role === 'product' ? 'Product relation' : 'Related record'
    return {
      id: JSON.stringify([source_id, target_id, role]),
      source: source_id,
      target: target_id,
      sourceHandle: goesDown ? 'bottom' : 'top',
      targetHandle: goesDown ? 'top' : 'bottom',
      ariaLabel: `${label}: ${source.data.title} → ${target.data.title}`,
      style: { stroke: role === 'product' ? GOLD : GRAY, strokeWidth: 1.5 },
    } satisfies Edge
  })
  return { nodes, edges }
}

export function ProductGraph({ records, edges }: ProductGraphProps) {
  const titleId = useId()
  const { tier } = useBreakpoint()
  const columns = tier === 'compact' ? 2 : tier === 'medium' ? 3 : 5
  const [filters, setFilters] = useState<ProductGraphFilters>({})
  const products = useMemo(() => records.filter(record => record.kind === 'product').sort((a, b) => a.title.localeCompare(b.title, 'en')), [records])
  const kinds = useMemo(() => [...new Set(records.map(record => record.kind))].sort(), [records])
  const view = useMemo(() => buildProductGraph(records, edges, filters), [records, edges, filters])
  const graph = useMemo(() => layoutGraph(view, Boolean(filters.productId), columns), [view, filters.productId, columns])
  const viewportKey = JSON.stringify(graph.nodes.map(({ id, position }) => [id, position.x, position.y]))
  const invalidDates = Boolean(filters.editedFrom && filters.editedTo && filters.editedFrom > filters.editedTo)
  const hasFilters = Boolean(filters.productId || filters.kind || filters.editedFrom || filters.editedTo)
  function filter<K extends keyof ProductGraphFilters>(key: K, value: ProductGraphFilters[K]) {
    setFilters(previous => ({ ...previous, [key]: value }))
  }

  return (
    <section aria-labelledby={titleId} className="min-w-0 space-y-4 text-[var(--foreground)]">
      <header>
        <h2 id={titleId} className="text-lg font-semibold">Product graph</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Read-only map of records and confirmed relations from Notion.</p>
      </header>

      <fieldset className="grid min-w-0 grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <legend className="sr-only">Graph filters</legend>
        <label className={LABEL_CLASS}>
          Product
          <select className={FILTER_CLASS} aria-label="Product" value={filters.productId ?? ''} onChange={event => filter('productId', event.target.value)}>
            <option value="">All products</option>
            {products.map(product => <option key={product.notion_id} value={product.notion_id}>{product.title || 'Untitled'}</option>)}
          </select>
        </label>
        <label className={LABEL_CLASS}>
          Entity
          <select className={FILTER_CLASS} aria-label="Entity" value={filters.kind ?? ''} onChange={event => filter('kind', event.target.value)}>
            <option value="">All entities</option>
            {kinds.map(kind => <option key={kind} value={kind}>{kindLabel(kind)}</option>)}
          </select>
        </label>
        <label className={LABEL_CLASS}>
          Edited from (UTC)
          <input className={FILTER_CLASS} type="date" aria-invalid={invalidDates} value={filters.editedFrom ?? ''} onChange={event => filter('editedFrom', event.target.value)} />
        </label>
        <label className={LABEL_CLASS}>
          Edited through (UTC)
          <input className={FILTER_CLASS} type="date" aria-invalid={invalidDates} value={filters.editedTo ?? ''} onChange={event => filter('editedTo', event.target.value)} />
        </label>
        <label className={LABEL_CLASS}>
          Depth
          <select
            className={FILTER_CLASS}
            aria-label="Depth"
            value={filters.productId ? filters.depth ?? PRODUCT_GRAPH_LIMITS.defaultDepth : ''}
            disabled={!filters.productId}
            onChange={event => filter('depth', Number(event.target.value))}
          >
            <option value="" disabled>Select a product</option>
            <option value={0}>Product only</option>
            <option value={1}>1 link away</option>
            {Array.from({ length: PRODUCT_GRAPH_LIMITS.depth - 1 }, (_, i) => i + 2).map(depth => (
              <option key={depth} value={depth}>{depth} links away</option>
            ))}
          </select>
        </label>
      </fieldset>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted-foreground)]">
        <p role="status">
          {invalidDates ? 'The end date must be on or after the start date.' : (
            <>{graph.nodes.length} records · {graph.edges.length} relations{view.truncated && ' · Display limit reached; narrow the filters to see more.'}</>
          )}
        </p>
        {graph.edges.length > 0 && (
          <>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4" style={{ backgroundColor: GOLD }} /> Product relation</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4" style={{ backgroundColor: GRAY }} /> Related record</span>
          </>
        )}
        {hasFilters && (
          <button type="button" className="rounded-sm text-[var(--foreground)] underline outline-offset-4 focus-visible:outline-2 focus-visible:outline-[var(--ring)]" onClick={() => setFilters({})}>
            Clear filters
          </button>
        )}
      </div>

      <div role="group" aria-label="Notion product relationships" className="h-[clamp(20rem,55vh,42rem)] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--background)]">
        {graph.nodes.length ? (
          <ReactFlow
            key={viewportKey}
            nodes={graph.nodes}
            edges={graph.edges}
            nodeTypes={NODE_TYPES}
            nodesDraggable={false}
            nodesConnectable={false}
            edgesUpdatable={false}
            elementsSelectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            deleteKeyCode={null}
            zoomOnScroll={false}
            zoomOnDoubleClick={false}
            minZoom={0.15}
            fitView
            fitViewOptions={FIT_OPTIONS}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} color="var(--border)" />
            <Controls
              className={CONTROLS_CLASS}
              showInteractive={false}
              fitViewOptions={FIT_OPTIONS}
            />
          </ReactFlow>
        ) : (
          <div className="grid h-full place-content-center gap-2 p-5 text-center">
            <p className="text-sm font-semibold">{records.length ? 'No Notion records match these filters' : 'No Notion records to show'}</p>
            <p className="text-sm text-[var(--muted-foreground)]">{records.length ? 'Try a different product, entity, or date range.' : 'Records available to this workspace will appear here.'}</p>
          </div>
        )}
      </div>

      {graph.edges.length > 0 && (
        <details className="text-sm text-[var(--muted-foreground)]">
          <summary className="w-fit cursor-pointer rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-[var(--ring)]">Read relations as text</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {graph.edges.map(edge => <li key={edge.id} className="break-words">{edge.ariaLabel}</li>)}
          </ul>
        </details>
      )}
    </section>
  )
}

export default ProductGraph
