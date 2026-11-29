import { createClient as createSupabaseClient } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { canonicalNotionId } from './entities'

type ErrorCode = 'bad_request' | 'not_authenticated' | 'not_found' | 'not_configured' | 'database_unavailable' | 'not_connected'

export class SynapseError extends Error {
  constructor(public readonly code: ErrorCode) { super(code) }
}

export function requireId(value: unknown) {
  const id = canonicalNotionId(value)
  if (!id) throw new SynapseError('bad_request')
  return id
}

export async function requireSynapseUser() {
  const db = await createClient()
  const { data: { user }, error } = await db.auth.getUser()
  if (error || !user) throw new SynapseError('not_authenticated')
  return { db, userId: user.id }
}

export async function requireMembership(input: unknown) {
  const workspaceId = requireId(input)
  const { db, userId } = await requireSynapseUser()
  const result = await db.from('synapse_workspace_members').select('workspace_id')
    .eq('workspace_id', workspaceId).eq('user_id', userId).maybeSingle()
  if (result.error) throw new SynapseError('database_unavailable')
  if (!result.data) throw new SynapseError('not_found')
  return { db, workspaceId, userId }
}

export type SynapseScope = Awaited<ReturnType<typeof requireMembership>>

export function createSynapseService() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) throw new SynapseError('not_configured')
  return createSupabaseClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

export function scopeArgs(scope: SynapseScope) {
  return { p_workspace_id: scope.workspaceId, p_user_id: scope.userId }
}

export function requireSameOrigin(request: Request) {
  const appOrigin = process.env.SYNAPSE_APP_ORIGIN ?? new URL(request.url).origin
  if (request.headers.get('origin') !== appOrigin) throw new SynapseError('bad_request')
}

export async function readRequestObject(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get('content-length')) > 16_384) throw new SynapseError('bad_request')
  try {
    const raw = await request.text()
    if (raw.length > 16_384) throw new SynapseError('bad_request')
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new SynapseError('bad_request')
    return value as Record<string, unknown>
  } catch {
    throw new SynapseError('bad_request')
  }
}
