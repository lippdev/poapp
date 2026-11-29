import {
  canonicalNotionId, ENTITY_KINDS, RECORD_FIELDS,
  type MappingProperties, type NotionMapping, type SynapseProjection,
} from './entities'

type JsonObject = Record<string, unknown>
type ReadProperty = (pageId: string, propertyId: string) => Promise<unknown>

export class NotionProjectionError extends Error {
  constructor(public code: 'invalid_mapping' | 'invalid_record' | 'incomplete_relation') {
    super(code)
  }
}

const asObject = (value: unknown): JsonObject | null => value && typeof value === 'object' && !Array.isArray(value) ? value as JsonObject : null
const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : []

function properties(value: unknown) {
  const result = new Map<string, JsonObject>()
  for (const property of Object.values(asObject(value) ?? {})) {
    const item = asObject(property)
    if (item && typeof item.id === 'string') result.set(item.id, item)
  }
  return result
}

function mappingId(value: unknown) {
  if (typeof value !== 'string' || !value.trim() || value.length > 128) throw new NotionProjectionError('invalid_mapping')
  return value
}

export function parseNotionMapping(input: unknown): NotionMapping {
  const raw = asObject(input)
  const source = canonicalNotionId(raw?.source_id)
  const kind = ENTITY_KINDS.find(candidate => candidate === raw?.kind)
  const map = asObject(raw?.properties)
  if (!source || !kind || !map) throw new NotionProjectionError('invalid_mapping')

  const fields: MappingProperties['fields'] = {}
  const entries = asObject(map.fields)
  if (map.fields != null && !entries) throw new NotionProjectionError('invalid_mapping')
  for (const [key, value] of Object.entries(entries ?? {})) {
    const field = RECORD_FIELDS.find(candidate => candidate === key)
    if (!field) throw new NotionProjectionError('invalid_mapping')
    fields[field] = mappingId(value)
  }

  if (map.relations != null && !Array.isArray(map.relations)) throw new NotionProjectionError('invalid_mapping')
  const rawRelations = asArray(map.relations)
  if (rawRelations.length > 16) throw new NotionProjectionError('invalid_mapping')
  const relations = rawRelations.map((value): MappingProperties['relations'][number] => {
    const relation = asObject(value)
    if (relation?.role !== 'related' && relation?.role !== 'product') throw new NotionProjectionError('invalid_mapping')
    return { property_id: mappingId(relation.property_id), role: relation.role }
  })
  const title = mappingId(map.title)
  const ids = [title, ...Object.values(fields), ...relations.map(relation => relation.property_id)]
  if (new Set(ids).size !== ids.length) throw new NotionProjectionError('invalid_mapping')
  return { source_id: source, kind, properties: { title, fields, relations } }
}

const FIELD_TYPES = new Set(['title', 'rich_text', 'select', 'status', 'multi_select', 'date', 'number', 'checkbox', 'url'])

export function validateNotionMapping(mapping: NotionMapping, dataSource: unknown) {
  const source = asObject(dataSource)
  if (canonicalNotionId(source?.id) !== mapping.source_id) throw new NotionProjectionError('invalid_mapping')
  const available = properties(source?.properties)
  if (available.get(mapping.properties.title)?.type !== 'title') throw new NotionProjectionError('invalid_mapping')
  for (const id of Object.values(mapping.properties.fields)) {
    const type = available.get(id)?.type
    if (typeof type !== 'string' || !FIELD_TYPES.has(type)) throw new NotionProjectionError('invalid_mapping')
  }
  for (const { property_id } of mapping.properties.relations) {
    if (available.get(property_id)?.type !== 'relation') throw new NotionProjectionError('invalid_mapping')
  }
}

export function mappedPropertyIds(properties: MappingProperties) {
  return [properties.title, ...Object.values(properties.fields), ...properties.relations.map(item => item.property_id)]
}

function textProperty(item: JsonObject | undefined) {
  switch (item?.type) {
    case 'title':
    case 'rich_text':
      return asArray(item[item.type]).map(segment => {
        const text = asObject(segment)?.plain_text
        return typeof text === 'string' ? text : ''
      }).join('').trim()
    case 'select':
    case 'status':
      return asObject(item[item.type])?.name
    case 'multi_select':
      return asArray(item.multi_select).map(value => asObject(value)?.name).filter(name => typeof name === 'string').join(', ')
    case 'date':
      return asObject(item.date)?.start
    case 'number':
    case 'checkbox':
    case 'url':
      return item[item.type]
  }
}

function safeTitle(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, 500) : 'Untitled'
}

export async function projectNotionPage(raw: unknown, mapping: NotionMapping, readProperty: ReadProperty): Promise<SynapseProjection | null> {
  const page = asObject(raw)
  const identity = canonicalNotionId(page?.id)
  if (page?.object !== 'page' || !identity || canonicalNotionId(asObject(page.parent)?.data_source_id) !== mapping.source_id) {
    throw new NotionProjectionError('invalid_record')
  }
  if (page.in_trash === true || page.archived === true) return null
  const editedAt = page.last_edited_time
  if (typeof editedAt !== 'string' || !Number.isFinite(Date.parse(editedAt))) throw new NotionProjectionError('invalid_record')
  const current = properties(page.properties)
  const title = current.get(mapping.properties.title)
  if (title?.type !== 'title') throw new NotionProjectionError('invalid_record')

  const fields: SynapseProjection['fields'] = {}
  for (const field of RECORD_FIELDS) {
    const id = mapping.properties.fields[field]
    if (!id) continue
    const property = current.get(id)
    if (!property || typeof property.type !== 'string' || !FIELD_TYPES.has(property.type)) {
      throw new NotionProjectionError('invalid_record')
    }
    const value = textProperty(property)
    if (typeof value === 'string' && value.trim()) fields[field] = value.trim().slice(0, 4000)
    if (typeof value === 'number' || typeof value === 'boolean') fields[field] = String(value)
  }

  const relations: SynapseProjection['relations'] = []
  for (const { property_id, role } of mapping.properties.relations) {
    const property = current.get(property_id)
    if (property?.type !== 'relation' || !Array.isArray(property.relation)) throw new NotionProjectionError('invalid_record')
    let targets = property.relation
    if (property.has_more === true) {
      const full = asObject(await readProperty(identity, property_id))
      if (full?.object !== 'list' || full.complete !== true || !Array.isArray(full.results)) {
        throw new NotionProjectionError('incomplete_relation')
      }
      targets = full.results.map(result => {
        const item = asObject(result)
        if (item?.type !== 'relation') throw new NotionProjectionError('incomplete_relation')
        return item.relation
      })
    }
    const ids = new Set<string>()
    for (const rawTarget of targets) {
      const target = canonicalNotionId(asObject(rawTarget)?.id)
      if (!target) throw new NotionProjectionError('incomplete_relation')
      ids.add(target)
    }
    for (const target_id of ids) relations.push({ property_id, role, target_id })
  }

  return {
    notion_id: identity, kind: mapping.kind, title: safeTitle(textProperty(title)),
    source_url: `https://www.notion.so/${identity.replaceAll('-', '')}`, edited_at: new Date(editedAt).toISOString(),
    fields, relations,
  }
}
