export const ENTITY_KINDS = [
  'product', 'meeting', 'memory', 'discovery', 'feedback', 'user_story',
  'task', 'decision', 'stakeholder', 'acceptance_criterion',
] as const

export type EntityKind = typeof ENTITY_KINDS[number]

export const RECORD_FIELDS = [
  'summary', 'status', 'objectives', 'business_context', 'business_rules',
  'acceptance_criteria', 'due_date', 'occurred_at', 'priority',
] as const

export type RecordField = typeof RECORD_FIELDS[number]
export type RelationRole = 'product' | 'related'

export interface MappingProperties {
  title: string
  fields: Partial<Record<RecordField, string>>
  relations: { property_id: string; role: RelationRole }[]
}

export interface NotionMapping {
  source_id: string
  kind: EntityKind
  properties: MappingProperties
}

export interface SynapseRelation {
  property_id: string
  target_id: string
  role: RelationRole
}

export interface SynapseRecord {
  notion_id: string
  kind: EntityKind
  title: string
  source_url: string
  edited_at: string
  fields: Partial<Record<RecordField, string>>
}

export interface SynapseProjection extends SynapseRecord {
  relations: SynapseRelation[]
}

export function canonicalNotionId(value: unknown) {
  if (typeof value !== 'string') return null
  if (!/^(?:[0-9a-f]{32}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(value)) return null
  return value.toLowerCase().replaceAll('-', '').replace(/^(........)(....)(....)(....)(............)$/, '$1-$2-$3-$4-$5')
}
