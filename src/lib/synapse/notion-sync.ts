import type { NotionMapping, SynapseProjection } from './entities'
import { mappedPropertyIds, projectNotionPage, validateNotionMapping } from './notion-projection'

export const NOTION_CACHE_LEASE_MS = 30 * 60_000
const SYNC_OVERLAP_MS = 2 * 60_000

export interface SourceSnapshot {
  watermark: string | null
  visible_until: string | null
}

interface ReadSource {
  retrieveDataSource: (sourceId: string, options?: { signal?: AbortSignal }) => Promise<unknown>
  queryDataSource: (sourceId: string, options: {
    editedSince?: string; editedBefore?: string; propertyIds: string[]; signal?: AbortSignal
  }) => Promise<{ results: unknown[]; complete: boolean }>
  retrievePageProperty: (pageId: string, propertyId: string, options?: { signal?: AbortSignal }) => Promise<unknown>
}

export class NotionSyncError extends Error {
  constructor(public code: 'source_incomplete' | 'sync_conflict') { super(code) }
}

export async function syncNotionSource(
  client: ReadSource,
  mapping: NotionMapping,
  snapshot: SourceSnapshot,
  apply: (snapshot: {
    records: SynapseProjection[]; watermark: string; visibleUntil: string | null; complete: boolean
  }) => Promise<boolean>,
  options: { full?: boolean; signal?: AbortSignal; clock?: () => number } = {},
) {
  const clock = options.clock ?? Date.now
  const started = clock()
  const previous = snapshot.watermark ? Date.parse(snapshot.watermark) : NaN
  const lease = snapshot.visible_until ? Date.parse(snapshot.visible_until) : NaN
  const full = options.full === true || !Number.isFinite(previous) || !(lease > started)
  const requestWindow = full ? {} : {
    editedSince: new Date(Math.max(previous - SYNC_OVERLAP_MS, 0)).toISOString(),
    editedBefore: new Date(Math.max(started, previous)).toISOString(),
  }

  validateNotionMapping(mapping, await client.retrieveDataSource(mapping.source_id, { signal: options.signal }))
  const data = await client.queryDataSource(mapping.source_id, {
    ...requestWindow, propertyIds: mappedPropertyIds(mapping.properties), signal: options.signal,
  })
  if (!data.complete) throw new NotionSyncError('source_incomplete')

  const records = new Map<string, SynapseProjection>()
  for (const page of data.results) {
    options.signal?.throwIfAborted()
    const projected = await projectNotionPage(page, mapping,
      (id, property) => client.retrievePageProperty(id, property, { signal: options.signal }))
    if (!projected) continue
    const known = records.get(projected.notion_id)
    if (!known || known.edited_at <= projected.edited_at) records.set(projected.notion_id, projected)
  }

  const watermark = new Date(Math.max(started, Number.isFinite(previous) ? previous : started)).toISOString()
  const applied = await apply({
    records: [...records.values()], watermark,
    visibleUntil: full ? new Date(clock() + NOTION_CACHE_LEASE_MS).toISOString() : snapshot.visible_until,
    complete: full,
  })
  if (!applied) throw new NotionSyncError('sync_conflict')
  return { count: records.size, full }
}
