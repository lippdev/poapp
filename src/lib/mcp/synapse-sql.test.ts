import { readFileSync } from 'node:fs'
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ALICE, BOB, createTestDatabase } from './test-db'
import { generateToken } from './token'

const uuid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const MAIN = uuid(1)
const OTHER = uuid(2)
const PROJECT = uuid(10)
const ONLY_OTHER = uuid(11)
const LEGACY = generateToken()
const SCOPED = generateToken('synapse')
let db: PGlite

async function as(role: 'anon' | 'authenticated' | 'service_role', sql: string, params: unknown[] = [], user = '') {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [user])
  await db.exec(`set role ${role}`)
  try { return (await db.query(sql, params)).rows } finally { await db.exec('reset role') }
}

async function issue(workspace: string, user: string, token = generateToken('synapse'), name = '  Product Ops  ') {
  return as('authenticated', 'select public.synapse_mcp_create_token($1, $2, $3, $4) as token',
    [workspace, name, token.hash, token.prefix], user)
}

async function context(project: string, token = SCOPED.token) {
  const [row] = await as('anon', 'select public.mcp_get_product_context($1, $2) as context', [token, project])
  return (row as { context: unknown }).context
}

const relation = (role: 'product' | 'related', targetId = PROJECT) => ({ property_id: role.toUpperCase(), role, target_id: targetId })

async function seedRecord({
  workspace = MAIN, user = ALICE, source, id, kind, title, fields = {}, relations = [],
}: {
  workspace?: string; user?: string; source: string; id: string; kind: string; title: string
  fields?: Record<string, string>; relations?: ReturnType<typeof relation>[]
}) {
  await db.query(`
    insert into public.synapse_notion_records
      (workspace_id, user_id, source_id, notion_id, kind, title, source_url, edited_at, fields, relations)
    values ($1, $2, $3, $4, $5, $6, $7, statement_timestamp(), $8::jsonb, $9::jsonb)
  `, [workspace, user, source, id, kind, title, `https://www.notion.so/${id}`, JSON.stringify(fields), JSON.stringify(relations)])
}

beforeAll(async () => {
  db = await createTestDatabase()
  await db.exec('create role service_role nologin')
  await db.query(`insert into public.mcp_tokens (user_id, name, token_hash, prefix, expires_at)
    values ($1, 'Existing Dotstell', $2, $3, now() + interval '30 days')`, [ALICE, LEGACY.hash, LEGACY.prefix])
  for (const migration of ['014_synapse_notion.sql', '015_synapse_mcp.sql']) {
    await db.exec(readFileSync(new URL(`../../../supabase/migrations/${migration}`, import.meta.url), 'utf8'))
  }
  await db.query("insert into public.synapse_workspaces values ($1, 'Main'), ($2, 'Other')", [MAIN, OTHER])
  await db.query(`insert into public.synapse_workspace_members values
    ($1,$2,'owner'), ($1,$3,'member'), ($4,$2,'owner')`, [MAIN, ALICE, BOB, OTHER])
  await db.query(`insert into public.synapse_notion_connections (workspace_id, user_id, notion_workspace_id, encrypted_token, connected_at)
    values ($1,$2,$5,'mock-encrypted-alice',now()), ($1,$3,$6,'mock-encrypted-bob',now()), ($4,$2,$7,'mock-encrypted-other',now())`,
  [MAIN, ALICE, BOB, OTHER, uuid(501), uuid(502), uuid(503)])
  for (const [workspace, user, source, kind, lease] of [
    [MAIN, ALICE, uuid(101), 'product', '1 hour'], [MAIN, ALICE, uuid(102), 'discovery', '1 hour'],
    [MAIN, ALICE, uuid(103), 'decision', '1 hour'], [MAIN, ALICE, uuid(104), 'feedback', '-1 hour'],
    [MAIN, ALICE, uuid(105), 'memory', null], [MAIN, BOB, uuid(101), 'product', '1 hour'],
    [MAIN, BOB, uuid(102), 'discovery', '1 hour'], [OTHER, ALICE, uuid(101), 'product', '1 hour'],
    [OTHER, ALICE, uuid(102), 'discovery', '1 hour'],
  ] as const) {
    await db.query(`insert into public.synapse_notion_mappings (workspace_id, user_id, source_id, kind, properties, visible_until)
      values ($1,$2,$3,$4,'{}',now() + $5::interval)`, [workspace, user, source, kind, lease])
  }

  await seedRecord({ source: uuid(101), id: PROJECT, kind: 'product', title: 'Projeto Índice', fields: { summary: 'Ação 🧪' }, relations: [relation('related', uuid(22))] })
  await seedRecord({ source: uuid(102), id: uuid(20), kind: 'discovery', title: 'Pesquisa vinculada', relations: [relation('product')] })
  await seedRecord({ source: uuid(103), id: uuid(21), kind: 'decision', title: 'Decisão vinculada', relations: [relation('related')] })
  await seedRecord({ source: uuid(103), id: uuid(22), kind: 'decision', title: 'Vínculo de saída' })
  await seedRecord({ source: uuid(103), id: uuid(23), kind: 'decision', title: 'Sem relação' })
  await seedRecord({ source: uuid(104), id: uuid(24), kind: 'feedback', title: 'Lease vencida', relations: [relation('product')] })
  await seedRecord({ source: uuid(105), id: uuid(25), kind: 'memory', title: 'Sem lease', relations: [relation('product')] })
  await seedRecord({ user: BOB, source: uuid(101), id: PROJECT, kind: 'product', title: 'Bob não é Alice' })
  await seedRecord({ user: BOB, source: uuid(102), id: uuid(26), kind: 'discovery', title: 'Pesquisa privada de Bob', relations: [relation('product')] })
  await seedRecord({ workspace: OTHER, source: uuid(101), id: PROJECT, kind: 'product', title: 'Outro workspace' })
  await seedRecord({ workspace: OTHER, source: uuid(101), id: ONLY_OTHER, kind: 'product', title: 'Projeto fora do escopo' })
  await seedRecord({ workspace: OTHER, source: uuid(102), id: uuid(28), kind: 'discovery', title: 'Pesquisa de outro workspace', relations: [relation('product')] })
  await issue(MAIN, ALICE, SCOPED)
}, 60_000)

afterAll(async () => { await db?.close() })

describe('Synapse MCP SQL against migration 014', () => {
  it('creates only via an authenticated membership and returns metadata but neither hash nor bearer', async () => {
    const next = generateToken('synapse')
    expect(await issue(MAIN, BOB, next)).toEqual([{ token: {
      id: expect.any(String), workspace: MAIN, scope: 'synapse', name: 'Product Ops', prefix: next.prefix,
      expires_at: expect.any(String), created_at: expect.any(String),
    } }])
    await expect(issue(OTHER, BOB)).rejects.toThrow('workspace membership required')
    await expect(issue(MAIN, BOB, generateToken('synapse'), '   ')).rejects.toThrow('invalid token metadata')
    await expect(as('anon', 'select public.synapse_mcp_create_token($1,$2,$3,$4)',
      [MAIN, 'disallowed', next.hash, next.prefix])).rejects.toThrow(/permission denied/)
    await expect(as('authenticated', `insert into public.mcp_tokens
      (user_id, workspace_id, scope, name, token_hash, prefix, expires_at)
      values ($1,$2,'synapse','direct',$3,$4,now() + interval '5 days')`,
    [BOB, OTHER, next.hash, next.prefix], BOB)).rejects.toThrow(/permission denied/)
    expect(await as('authenticated', "select name from public.mcp_tokens where scope = 'synapse'", [], BOB))
      .toEqual([{ name: 'Product Ops' }])
    await expect(as('authenticated', 'select public.mcp_resolve_synapse($1)', [SCOPED.token], BOB))
      .rejects.toThrow(/permission denied/)
  })

  it('returns only live, directly linked context for the token workspace and member', async () => {
    const result = await context(PROJECT)
    expect(result).toEqual({
      project: { id: PROJECT, kind: 'product', title: 'Projeto Índice', source_url: `https://www.notion.so/${PROJECT}`, edited_at: expect.any(String), fields: { summary: 'Ação 🧪' } },
      related: expect.arrayContaining([
        expect.objectContaining({ id: uuid(20), title: 'Pesquisa vinculada' }),
        expect.objectContaining({ id: uuid(21), title: 'Decisão vinculada' }),
        expect.objectContaining({ id: uuid(22), title: 'Vínculo de saída' }),
      ]),
      truncated: false,
    })
    expect((result as { related: unknown[] }).related).toHaveLength(3)
    expect(await context(ONLY_OTHER)).toBeNull()
    expect(await context(uuid(20))).toBeNull()
  })

  it('caps issued active tokens for one account', async () => {
    try {
      for (let i = 0; i < 9; i++) await issue(MAIN, BOB, generateToken('synapse'), 'Cap test')
      await expect(issue(MAIN, BOB)).rejects.toThrow('active token limit reached')
    } finally {
      await db.query("delete from public.mcp_tokens where user_id = $1 and name = 'Cap test'", [BOB])
    }
  })

  it('keeps the two scopes isolated even when their RPCs are called directly', async () => {
    expect(await as('anon', 'select public.mcp_check_token($1) as valid', [LEGACY.token])).toEqual([{ valid: true }])
    await expect(as('anon', 'select public.mcp_check_token($1)', [SCOPED.token])).rejects.toThrow('invalid_token')
    await expect(as('anon', 'select * from public.mcp_recent_notes($1, 5)', [SCOPED.token])).rejects.toThrow('invalid_token')
    await expect(context(PROJECT, LEGACY.token)).rejects.toThrow('invalid_token')
    await expect(as('anon', 'select public.mcp_check_synapse_token($1)', [LEGACY.token])).rejects.toThrow('invalid_token')
    await expect(as('anon', 'select workspace_id from public.synapse_notion_connections')).rejects.toThrow(/permission denied/)
  })

  it('counts scoped calls only and logs no project ID, record contents, or token', async () => {
    const read = async () => (await db.query<{ use_count: number; last_used_at: string | null; tool: string }>(`
      select t.use_count::int, t.last_used_at, e.id, e.tool, e.token_id, e.at
      from public.mcp_tokens t left join public.mcp_token_events e on t.id = e.token_id
      where t.token_hash = $1 order by e.id desc limit 1`, [SCOPED.hash])).rows[0]
    const before = await read()
    expect(await as('anon', 'select public.mcp_check_synapse_token($1) as valid', [SCOPED.token])).toEqual([{ valid: true }])
    expect(await read()).toEqual(before)
    await context(PROJECT)
    const after = await read()
    expect(after).toMatchObject({ use_count: Number(before.use_count) + 1, tool: 'get_product_context' })
    expect(after.last_used_at).not.toBeNull()
    expect(JSON.stringify(after)).not.toMatch(new RegExp(`${PROJECT}|${SCOPED.hash}|${SCOPED.token}|Projeto Índice`))
  })

  it('caps related records and reports that the context is partial', async () => {
    const extraIds = Array.from({ length: 12 }, (_, i) => uuid(300 + i))
    try {
      for (const id of extraIds) {
        await seedRecord({ source: uuid(102), id, kind: 'discovery', title: 'Outra descoberta', relations: [relation('product')] })
      }
      const result = await context(PROJECT) as { related: unknown[]; truncated: boolean }
      expect(result.truncated).toBe(true)
      expect(result.related).toHaveLength(12)
    } finally {
      await db.query('delete from public.synapse_notion_records where notion_id = any($1::uuid[])', [extraIds])
    }
  })

  it('rejects expired and revoked tokens and cannot reactivate an explicitly revoked token', async () => {
    const expired = generateToken('synapse')
    await db.query(`insert into public.mcp_tokens
      (user_id, workspace_id, scope, name, token_hash, prefix, created_at, expires_at)
      values ($1, $2, 'synapse', 'Old', $3, $4, now() - interval '2 days', now() - interval '1 day')`,
    [ALICE, MAIN, expired.hash, expired.prefix])
    await expect(context(PROJECT, expired.token)).rejects.toThrow('invalid_token')

    const revoked = generateToken('synapse')
    await issue(MAIN, ALICE, revoked)
    await as('authenticated', 'update public.mcp_tokens set revoked_at = now() where prefix = $1', [revoked.prefix], ALICE)
    await as('authenticated', 'update public.mcp_tokens set revoked_at = null where prefix = $1', [revoked.prefix], ALICE)
    await expect(context(PROJECT, revoked.token)).rejects.toThrow('invalid_token')
  })

  it('removes access on disconnect, isolates other workspaces, and cannot revive a removed member token', async () => {
    const other = generateToken('synapse')
    await issue(OTHER, ALICE, other)
    expect(await context(ONLY_OTHER, other.token)).toMatchObject({ project: { id: ONLY_OTHER } })
    await as('service_role', 'select public.synapse_disconnect_notion($1, $2)', [OTHER, ALICE])
    expect(await context(ONLY_OTHER, other.token)).toBeNull()
    expect(await context(PROJECT)).toMatchObject({ project: { id: PROJECT } })
    await db.query('delete from public.synapse_workspace_members where workspace_id = $1 and user_id = $2', [OTHER, ALICE])
    await db.query("insert into public.synapse_workspace_members values ($1,$2,'member')", [OTHER, ALICE])
    await expect(context(PROJECT, other.token)).rejects.toThrow('invalid_token')
  })

  it('does not return the previous cache after a Notion reconnection in the same workspace', async () => {
    const state = 'a'.repeat(64)
    await as('service_role', `select public.synapse_begin_notion_oauth($1,$2,$3,now() + interval '15 minutes')`,
      [MAIN, ALICE, state])
    await as('service_role', 'select public.synapse_complete_notion_oauth($1,$2,$3,$4,$5,$6)',
      [MAIN, ALICE, state, uuid(501), 'Main Notion', 'mock-encrypted-new-connection'])
    expect(await context(PROJECT)).toBeNull()
  })
})
