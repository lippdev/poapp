import { requireSynapseUser, SynapseError } from './access'
import { canonicalNotionId, type SynapseRecord } from './entities'
import type { ContextEdge } from './context'

export interface WorkspaceItem { id: string; name: string }
export interface ConnectionState { notion_workspace_name: string | null; connected_at: string | null }
export interface MappingState {
  source_id: string
  kind: string
  properties: { title: string; fields: Record<string, string>; relations: { property_id: string; role: 'product' | 'related' }[] }
  watermark: string | null
  visible_until: string | null
}

export async function loadWorkspace(requested?: string) {
  const { db, userId } = await requireSynapseUser()
  const result = await db.from('synapse_workspaces').select('id, name').order('name').order('id')
  if (result.error) throw new SynapseError('database_unavailable')
  const workspaces = result.data as WorkspaceItem[]
  const explicit = requested ? canonicalNotionId(requested) : null
  const workspace = requested ? workspaces.find(item => item.id === explicit) : workspaces[0]
  return { workspaces, workspace, db, userId }
}

export type LoadedWorkspace = Awaited<ReturnType<typeof loadWorkspace>>

export async function loadWorkspaceStatus({ db, userId, workspace }: LoadedWorkspace) {
  if (!workspace) return { connection: null, mappings: [], activeSourceCount: 0 }
  const [connection, mappings] = await Promise.all([
    db.from('synapse_notion_connections').select('notion_workspace_name, connected_at')
      .eq('workspace_id', workspace.id).eq('user_id', userId).maybeSingle(),
    db.from('synapse_notion_mappings').select('source_id, kind, properties, watermark, visible_until')
      .eq('workspace_id', workspace.id).eq('user_id', userId).order('kind'),
  ])
  if (connection.error || mappings.error) throw new SynapseError('database_unavailable')
  const sourceMappings = mappings.data as MappingState[]
  const now = Date.now()
  const activeSourceCount = sourceMappings.filter(mapping => mapping.visible_until && Date.parse(mapping.visible_until) > now).length
  return { connection: connection.data as ConnectionState | null, mappings: sourceMappings, activeSourceCount }
}

const RECORD_LIMIT = 400

export async function loadWorkspaceRecords({ db, userId, workspace }: LoadedWorkspace, productId?: string) {
  if (!workspace) return { records: [], edges: [], truncated: false }
  const fields = 'notion_id, kind, title, source_url, edited_at, fields'
  const base = () => db.from('synapse_notion_records').select(fields).eq('workspace_id', workspace.id).eq('user_id', userId)
  const [rows, sourceEdges] = await Promise.all([
    base().order('edited_at', { ascending: false }).order('notion_id').limit(RECORD_LIMIT + 1),
    db.rpc('synapse_notion_edges', { p_workspace_id: workspace.id }).limit(1000),
  ])
  if (rows.error || sourceEdges.error) throw new SynapseError('database_unavailable')

  const records = (rows.data as SynapseRecord[]).slice(0, RECORD_LIMIT)
  const edges = sourceEdges.data as ContextEdge[]
  const missing = new Set<string>()
  if (productId) {
    missing.add(productId)
    for (const edge of edges) {
      if (edge.source_id === productId) missing.add(edge.target_id)
      if (edge.target_id === productId) missing.add(edge.source_id)
    }
    for (const record of records) missing.delete(record.notion_id)
  }
  const addenda = [...missing].slice(0, 350)
  for (let offset = 0; offset < addenda.length; offset += 80) {
    const res = await base().in('notion_id', addenda.slice(offset, offset + 80))
    if (res.error) throw new SynapseError('database_unavailable')
    records.push(...(res.data as SynapseRecord[]))
  }
  const unique = [...new Map(records.map(record => [record.notion_id, record])).values()]
  return { records: unique, edges, truncated: rows.data.length > RECORD_LIMIT || edges.length === 1000 || addenda.length < missing.size }
}
