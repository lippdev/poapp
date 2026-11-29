import { describe, expect, it, vi } from 'vitest'
import { mappedPropertyIds, parseNotionMapping, projectNotionPage, validateNotionMapping } from './notion-projection'

const sourceId = '20000000-0000-4000-8000-000000000001'
const pageId = '20000000-0000-4000-8000-000000000002'
const targetIds = Array.from({ length: 30 }, (_, index) => `20000000-0000-4000-8000-${(100 + index).toString().padStart(12, '0')}`)
const mapping = parseNotionMapping({
  source_id: sourceId,
  kind: 'meeting',
  properties: { title: 'title', fields: { summary: 'abc%7D' }, relations: [{ property_id: 'xy', role: 'product' }] },
})
const source = {
  id: sourceId,
  properties: {
    'Custom title': { id: 'title', type: 'title' },
    'Custom context': { id: 'abc%7D', type: 'rich_text' },
    Product: { id: 'xy', type: 'relation' },
  },
}
const page = {
  object: 'page',
  id: pageId,
  parent: { data_source_id: sourceId },
  last_edited_time: '2026-11-28T18:31:00.000Z',
  url: 'javascript:alert(1)',
  properties: {
    Renamed: { id: 'title', type: 'title', title: [{ plain_text: '<b>Planning</b>' }] },
    Context: { id: 'abc%7D', type: 'rich_text', rich_text: [{ plain_text: 'Notes from the product team' }] },
    Product: { id: 'xy', type: 'relation', has_more: true, relation: [{ id: targetIds[0] }] },
    Unmapped: { id: 'not-selected', type: 'rich_text', rich_text: [{ plain_text: 'Do not project' }] },
  },
}

describe('Synapse Notion mapping', () => {
  it('selects properties by immutable id and rejects changed or missing types', () => {
    expect(mappedPropertyIds(mapping.properties)).toEqual(['title', 'abc%7D', 'xy'])
    expect(() => validateNotionMapping(mapping, source)).not.toThrow()
    expect(() => validateNotionMapping(mapping, { ...source, properties: { Title: source.properties['Custom title'] } })).toThrow('invalid_mapping')
    expect(() => parseNotionMapping({ ...mapping, properties: { ...mapping.properties, relations: [{ property_id: 'title', role: 'product' }] } })).toThrow('invalid_mapping')
  })

  it('projects only selected fields, plain text and a safe original page link, including every relation item', async () => {
    const readProperty = vi.fn(async () => ({
      object: 'list', complete: true,
      results: [...targetIds, targetIds[0]].map(id => ({ type: 'relation', relation: { id } })),
    }))
    const result = await projectNotionPage(page, mapping, readProperty)
    expect(readProperty).toHaveBeenCalledExactlyOnceWith(pageId, 'xy')
    expect(result).toMatchObject({
      notion_id: pageId, kind: 'meeting', title: '<b>Planning</b>',
      fields: { summary: 'Notes from the product team' },
      source_url: 'https://www.notion.so/20000000000040008000000000000002',
    })
    expect(result?.relations).toEqual(targetIds.map(target_id => ({ target_id, role: 'product', property_id: 'xy' })))
    expect(JSON.stringify(result)).not.toContain('Do not project')
  })

  it('does not confirm partial relations, wrong data sources, or trashed pages as records', async () => {
    const readProperty = vi.fn(async () => ({ object: 'list', complete: false, results: [] }))
    await expect(projectNotionPage(page, mapping, readProperty)).rejects.toThrow('incomplete_relation')
    await expect(projectNotionPage({ ...page, parent: { data_source_id: pageId } }, mapping, readProperty)).rejects.toThrow('invalid_record')
    await expect(projectNotionPage({ ...page, in_trash: true }, mapping, readProperty)).resolves.toBeNull()
  })
})
