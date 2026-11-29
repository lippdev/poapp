import { NextResponse } from 'next/server'
import { createSynapseService, requireId, scopeArgs, SynapseError, type SynapseScope } from './access'
import { canonicalNotionId, type NotionMapping } from './entities'
import { createNotionClient, NotionClientError } from './notion-client'
import { NotionOAuthError, openNotionToken, readNotionOAuthConfig } from './notion-oauth'
import { NotionProjectionError, parseNotionMapping, validateNotionMapping } from './notion-projection'
import { NotionSyncError, syncNotionSource } from './notion-sync'

const SAFE_HEADERS = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }
const ERROR_STATUS = {
  bad_request: 400, not_authenticated: 401, not_found: 404, not_configured: 503,
  database_unavailable: 503, not_connected: 409,
}

export function synapseJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: SAFE_HEADERS })
}

export function synapseRedirect(url: URL) {
  return NextResponse.redirect(url, { status: 303, headers: SAFE_HEADERS })
}

export function synapseFailure(error: unknown) {
  if (error instanceof SynapseError) return synapseJson({ error: error.code }, ERROR_STATUS[error.code])
  if (error instanceof NotionOAuthError) return synapseJson({ error: error.code }, error.code === 'not_configured' ? 503 : 409)
  if (error instanceof NotionProjectionError) return synapseJson({ error: error.code }, error.code === 'invalid_mapping' ? 422 : 502)
  if (error instanceof NotionSyncError) return synapseJson({ error: error.code }, 409)
  if (error instanceof NotionClientError) {
    if (error.status === 429) return synapseJson({ error: 'notion_rate_limited' }, 429)
    if (error.status === 401 || error.status === 403 || error.status === 404) {
      return synapseJson({ error: 'notion_access_revoked' }, 409)
    }
    return synapseJson({ error: 'notion_unavailable' }, 502)
  }
  return synapseJson({ error: 'server_error' }, 500)
}

export async function connectReadClient(scope: SynapseScope) {
  const config = readNotionOAuthConfig()
  const server = createSynapseService()
  const connection = await server.from('synapse_notion_connections').select('encrypted_token, revision')
    .eq('workspace_id', scope.workspaceId).eq('user_id', scope.userId).maybeSingle()
  if (connection.error) throw new SynapseError('database_unavailable')
  if (!connection.data?.encrypted_token) throw new SynapseError('not_connected')
  const token = openNotionToken(connection.data.encrypted_token, scope, config.encryptionKey)
  const revision: number = connection.data.revision
  return { server, client: createNotionClient(token), revision }
}

type ReadConnection = Awaited<ReturnType<typeof connectReadClient>>

async function inspectConnection<T>(scope: SynapseScope, connection: ReadConnection, work: () => Promise<T>) {
  try {
    return await work()
  } catch (error) {
    if (error instanceof NotionClientError && error.status === 401) {
      const invalidated = await connection.server.rpc('synapse_disconnect_notion', {
        ...scopeArgs(scope), p_connection_revision: connection.revision,
      })
      if (invalidated.error) throw new SynapseError('database_unavailable')
    }
    throw error
  }
}

type Shape = Record<string, unknown>
const object = (value: unknown): Shape | undefined => value && typeof value === 'object' && !Array.isArray(value) ? value as Shape : undefined

function mapSource(result: unknown) {
  const row = object(result)
  const sourceId = canonicalNotionId(row?.id)
  if (!sourceId || !row) return []
  const pieces = Array.isArray(row.title) ? row.title : []
  const title = pieces.map(piece => object(piece)?.plain_text).filter(text => typeof text === 'string').join('').trim()
  return [{
    id: sourceId, title: (title || 'Untitled data source').slice(0, 200),
    properties: Object.entries(object(row.properties) ?? {}).flatMap(([name, raw]) => {
      const item = object(raw)
      if (!item || typeof item.id !== 'string' || typeof item.type !== 'string') return []
      return [{ name: name.slice(0, 150), id: item.id, type: item.type }]
    }),
  }]
}

export async function listNotionSources(scope: SynapseScope, query: string | null, signal?: AbortSignal) {
  if (query && query.length > 150) throw new SynapseError('bad_request')
  const connection = await connectReadClient(scope)
  return inspectConnection(scope, connection, async () => {
    const result = await connection.client.listDataSources({ query: query || undefined, signal })
    return { sources: result.results.flatMap(mapSource), complete: result.complete }
  })
}

export async function keepNotionMapping(scope: SynapseScope, raw: unknown, signal?: AbortSignal) {
  const mapping = parseNotionMapping(raw)
  const connection = await connectReadClient(scope)
  return inspectConnection(scope, connection, async () => {
    const schema = await connection.client.retrieveDataSource(mapping.source_id, { signal })
    validateNotionMapping(mapping, schema)
    const result = await connection.server.rpc('synapse_set_notion_mapping', {
      ...scopeArgs(scope), p_source_id: mapping.source_id, p_kind: mapping.kind, p_properties: mapping.properties,
    })
    if (result.error) throw new SynapseError('database_unavailable')
    if (result.data == null) throw new NotionSyncError('sync_conflict')
    return { sourceId: mapping.source_id, revision: result.data as number }
  })
}

export async function syncMappedSource(scope: SynapseScope, rawSourceId: unknown, full: boolean, signal?: AbortSignal) {
  const sourceId = requireId(rawSourceId)
  const connection = await connectReadClient(scope)
  const result = await scope.db.from('synapse_notion_mappings').select('source_id, kind, properties, revision, watermark, visible_until')
    .eq('workspace_id', scope.workspaceId).eq('user_id', scope.userId).eq('source_id', sourceId).maybeSingle()
  if (result.error) throw new SynapseError('database_unavailable')
  if (!result.data) throw new SynapseError('not_found')
  const row = result.data as NotionMapping & { revision: number; watermark: string | null; visible_until: string | null }
  const args = { ...scopeArgs(scope), p_source_id: sourceId, p_mapping_revision: row.revision }

  return inspectConnection(scope, connection, async () => {
    try {
      return await syncNotionSource(connection.client, parseNotionMapping(row), row, async next => {
        const saved = await connection.server.rpc('synapse_apply_notion_sync', {
          ...args, p_connection_revision: connection.revision, p_watermark: next.watermark,
          p_visible_until: next.visibleUntil, p_records: next.records, p_complete: next.complete,
        })
        if (saved.error) throw new SynapseError('database_unavailable')
        return saved.data === true
      }, { full, signal })
    } catch (error) {
      if ((error instanceof NotionClientError && (error.status === 403 || error.status === 404))
        || (error instanceof NotionProjectionError && error.code === 'invalid_mapping')) {
        const invalidated = await connection.server.rpc('synapse_invalidate_notion_source', args)
        if (invalidated.error) throw new SynapseError('database_unavailable')
      }
      throw error
    }
  })
}
