import { describe, expect, it, vi } from 'vitest'
import type { NotionMapping } from './entities'
import { NOTION_CACHE_LEASE_MS, syncNotionSource } from './notion-sync'

const sourceId = '30000000-0000-4000-8000-000000000001'
const pageId = '30000000-0000-4000-8000-000000000002'
const now = Date.parse('2026-11-28T21:05:00Z')
const clock = () => now
const stored = { watermark: '2026-11-28T21:00:00.000Z', visible_until: '2026-11-28T21:30:00.000Z' }
const mapping: NotionMapping = {
  source_id: sourceId,
  kind: 'product',
  properties: { title: 'title', fields: {}, relations: [] },
}
const page = {
  object: 'page', id: pageId, parent: { data_source_id: sourceId },
  last_edited_time: '2026-11-28T21:01:00Z',
  properties: { Title: { id: 'title', type: 'title', title: [{ plain_text: 'Source page' }] } },
}

function fixture(complete = true, results: unknown[] = [page]) {
  return {
    retrieveDataSource: vi.fn(async () => ({ id: sourceId, properties: { Title: { id: 'title', type: 'title' } } })),
    queryDataSource: vi.fn(async () => ({ results, complete })),
    retrievePageProperty: vi.fn(async () => ({})),
  }
}

describe('Synapse Notion sync', () => {
  it('uses an overlapping cursor and does not extend authorization on incremental queries', async () => {
    const client = fixture(true, [page, page])
    const apply = vi.fn(async () => true)
    await expect(syncNotionSource(client, mapping, stored, apply, { clock })).resolves.toEqual({ count: 1, full: false })
    expect(client.queryDataSource).toHaveBeenCalledExactlyOnceWith(sourceId, expect.objectContaining({
      editedSince: '2026-11-28T20:58:00.000Z',
      editedBefore: '2026-11-28T21:05:00.000Z',
      propertyIds: ['title'],
    }))
    expect(apply).toHaveBeenCalledExactlyOnceWith({
      records: [expect.objectContaining({ notion_id: pageId })],
      complete: false, visibleUntil: stored.visible_until, watermark: '2026-11-28T21:05:00.000Z',
    })
  })

  it('reconciles an expired cache via an unfiltered snapshot, even when it is empty', async () => {
    const client = fixture(true, [])
    const apply = vi.fn(async () => true)
    await expect(syncNotionSource(client, mapping, { ...stored, visible_until: stored.watermark }, apply, { clock })).resolves.toEqual({ count: 0, full: true })
    expect(client.queryDataSource).toHaveBeenCalledExactlyOnceWith(sourceId, { propertyIds: ['title'], signal: undefined })
    expect(apply).toHaveBeenCalledExactlyOnceWith({
      records: [], complete: true, visibleUntil: new Date(now + NOTION_CACHE_LEASE_MS).toISOString(),
      watermark: '2026-11-28T21:05:00.000Z',
    })
  })

  it('never commits a partially read snapshot and reports concurrent modification', async () => {
    const apply = vi.fn(async () => false)
    await expect(syncNotionSource(fixture(false), mapping, stored, apply, { clock })).rejects.toThrow('source_incomplete')
    expect(apply).not.toHaveBeenCalled()
    await expect(syncNotionSource(fixture(), mapping, stored, apply, { clock })).rejects.toThrow('sync_conflict')
  })
})
