import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const ALICE = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
const NOTION = '00000000-0000-4000-8000-000000000010'
const SOURCE = '00000000-0000-4000-8000-000000000011'
const SECOND_SOURCE = '00000000-0000-4000-8000-000000000012'
const FIRST = '00000000-0000-4000-8000-000000000013'
const SECOND = '00000000-0000-4000-8000-000000000014'
const OTHER_USER = '00000000-0000-4000-8000-000000000015'
const OTHER_WORKSPACE = '00000000-0000-4000-8000-000000000016'
const EDITED = '2026-01-01T00:00:00Z'
const NEWER = '2026-02-01T00:00:00Z'
const STATE = 'a'.repeat(64)
const migration = readFileSync(new URL('../../../supabase/migrations/014_synapse_notion.sql', import.meta.url), 'utf8')
const mcpMigration = readFileSync(new URL('../../../supabase/migrations/015_synapse_mcp.sql', import.meta.url), 'utf8')
const schema = readFileSync(new URL('../../../supabase/schema.sql', import.meta.url), 'utf8')

type Role = 'anon' | 'authenticated' | 'service_role'
type Revision = number | string
type Snapshot = { mapping_revision: Revision; connection_revision: Revision; watermark: Date | null; visible_until: Date | null }
let db: PGlite
let workspaceId: string

async function as<T = Record<string, unknown>>(role: Role, user: string | null, sql: string, args: unknown[] = []) {
  return db.transaction(async tx => {
    await tx.exec(`set local role ${role}`)
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ''])
    return (await tx.query<T>(sql, args)).rows
  })
}

async function service<T>(call: string, args: unknown[]) {
  const [row] = await as<{ result: T }>('service_role', null, `select public.${call} as result`, args)
  return row.result
}

async function createWorkspace(name: string, user = ALICE) {
  const [row] = await as<{ id: string }>('authenticated', user, 'select public.synapse_create_workspace($1) as id', [name])
  return row.id
}

function begin(workspace = workspaceId, user = ALICE, hash = STATE) {
  return service<boolean>('synapse_begin_notion_oauth($1, $2, $3, now() + interval \'5 minutes\')', [workspace, user, hash])
}

function authorize(workspace = workspaceId, user = ALICE, hash = STATE, notion = NOTION) {
  return service<boolean>('synapse_complete_notion_oauth($1, $2, $3, $4, $5, $6)',
    [workspace, user, hash, notion, 'Notion test workspace', 'test ciphertext'])
}

function map(source = SOURCE, workspace = workspaceId, user = ALICE, kind = 'task', properties = {}) {
  return service<Revision | null>('synapse_set_notion_mapping($1, $2, $3, $4, $5)',
    [workspace, user, source, kind, JSON.stringify(properties)])
}

async function snapshot(source = SOURCE, workspace = workspaceId, user = ALICE) {
  const [row] = await as<Snapshot>('service_role', null, `
    select m.revision as mapping_revision, c.revision as connection_revision, m.watermark, m.visible_until
    from public.synapse_notion_mappings m join public.synapse_notion_connections c using (workspace_id, user_id)
    where workspace_id = $1 and user_id = $2 and m.source_id = $3
  `, [workspace, user, source])
  return row
}

function apply(
  state: Snapshot, records: unknown[], {
    workspace = workspaceId, user = ALICE, source = SOURCE,
    complete = true, watermark = EDITED, lease = '5 minutes',
  } = {},
) {
  return service<boolean>(
    'synapse_apply_notion_sync($1, $2, $3, $4, $5, $6, now() + $7::interval, $8, $9)',
    [workspace, user, source, state.mapping_revision, state.connection_revision, watermark, lease, JSON.stringify(records), complete],
  )
}

function record(notion_id: string, targets: string[] = []) {
  return {
    notion_id, kind: 'task', title: 'Synapse task', source_url: 'https://www.notion.so/test',
    edited_at: EDITED, fields: { summary: 'Safe summary' },
    relations: targets.map(target_id => ({ property_id: 'notion-property', target_id, role: 'related' })),
  }
}

function records(user = ALICE, workspace = workspaceId) {
  return as('authenticated', user, `
    select notion_id, title from public.synapse_notion_records where workspace_id = $1 order by notion_id
  `, [workspace])
}

function edges(user = ALICE, workspace = workspaceId) {
  return as('authenticated', user, 'select * from public.synapse_notion_edges($1) order by target_id', [workspace])
}

async function connect(workspace = workspaceId, user = ALICE) {
  expect(await begin(workspace, user)).toBe(true)
  expect(await authorize(workspace, user)).toBe(true)
  expect(await map(SOURCE, workspace, user)).not.toBeNull()
}

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    grant usage on schema public, auth to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
    insert into auth.users values ('${ALICE}'), ('${BOB}');
  `)
  await db.exec(migration)
}, 30_000)

beforeEach(async () => {
  await db.exec('truncate public.synapse_workspaces cascade')
  workspaceId = await createWorkspace('  My workspace  ')
})

afterAll(async () => { await db?.close() })

describe('Synapse workspace and Notion isolation', () => {
  it('appends the exact migration to the fresh schema', () => {
    expect(schema.endsWith(migration + '\n' + mcpMigration)).toBe(true)
  })

  it('atomically bootstraps an owner, exposes only live workspaces and denies direct mutation', async () => {
    const workspace = 'select id, name from public.synapse_workspaces'
    const members = 'select workspace_id, user_id, role from public.synapse_workspace_members'
    expect(await as('authenticated', ALICE, workspace)).toEqual([{ id: workspaceId, name: 'My workspace' }])
    expect(await as('authenticated', ALICE, members)).toEqual([{ workspace_id: workspaceId, user_id: ALICE, role: 'owner' }])
    expect(await as('authenticated', BOB, workspace)).toEqual([])
    expect(await as('authenticated', BOB, members)).toEqual([])
    await expect(createWorkspace('   ')).rejects.toThrow(/check constraint/)
    await expect(as('authenticated', null, 'select public.synapse_create_workspace($1)', ['No session']))
      .rejects.toThrow(/authentication required/)
    await expect(createWorkspace('No user row', FIRST)).rejects.toThrow(/foreign key constraint/)
    expect((await db.query('select id from public.synapse_workspaces')).rows).toEqual([{ id: workspaceId }])

    for (const table of [
      'synapse_workspaces', 'synapse_workspace_members', 'synapse_notion_connections',
      'synapse_notion_mappings', 'synapse_notion_records',
    ]) {
      await expect(as('anon', ALICE, `select 1 from public.${table}`)).rejects.toThrow(/permission denied/)
      for (const role of ['authenticated', 'service_role'] as const) {
        await expect(as(role, ALICE, `delete from public.${table}`)).rejects.toThrow(/permission denied/)
      }
    }
    await expect(as('anon', ALICE, 'select public.synapse_create_workspace($1)', ['Not allowed']))
      .rejects.toThrow(/permission denied/)
    await expect(as('anon', ALICE, 'select * from public.synapse_notion_edges($1)', [workspaceId]))
      .rejects.toThrow(/permission denied/)
    await expect(as('authenticated', ALICE, 'select public.synapse_disconnect_notion($1, $2)', [workspaceId, ALICE]))
      .rejects.toThrow(/permission denied/)
  })

  it('never exposes credentials, state or raw relations and removes a revoked member’s projection', async () => {
    await db.query("insert into public.synapse_workspace_members values ($1, $2, 'member')", [workspaceId, BOB])
    await connect()
    expect(await apply(await snapshot(), [record(FIRST)])).toBe(true)
    expect(await as('authenticated', BOB, 'select id from public.synapse_workspaces')).toEqual([{ id: workspaceId }])
    expect(await as('authenticated', BOB, 'select user_id, role from public.synapse_workspace_members'))
      .toEqual([{ user_id: BOB, role: 'member' }])
    for (const user of [ALICE, BOB]) {
      const ownRows = user === ALICE ? 1 : 0
      expect(await as('authenticated', user, 'select connected_at from public.synapse_notion_connections')).toHaveLength(ownRows)
      expect(await as('authenticated', user, 'select kind, properties from public.synapse_notion_mappings')).toHaveLength(ownRows)
      expect(await records(user)).toHaveLength(ownRows)
    }
    for (const column of ['encrypted_token', 'oauth_state_hash', 'oauth_state_expires_at', '*']) {
      await expect(as('authenticated', ALICE, `select ${column} from public.synapse_notion_connections`))
        .rejects.toThrow(/permission denied/)
    }
    for (const column of ['relations', '*']) {
      await expect(as('authenticated', ALICE, `select ${column} from public.synapse_notion_records`))
        .rejects.toThrow(/permission denied/)
    }
    await expect(db.query('insert into public.synapse_notion_connections (workspace_id, user_id) values ($1, $2)',
      [workspaceId, FIRST])).rejects.toThrow(/foreign key constraint/)
    await expect(db.query(`insert into public.synapse_notion_mappings (workspace_id, user_id, source_id, kind, properties)
      values ($1, $2, $3, 'task', '{}')`, [workspaceId, BOB, SOURCE])).rejects.toThrow(/foreign key constraint/)

    const state = await snapshot()
    await db.query('delete from public.synapse_workspace_members where workspace_id = $1 and user_id = $2', [workspaceId, ALICE])
    expect(await apply(state, [])).toBe(false)
    expect(await begin()).toBe(false)
    expect(await as('authenticated', ALICE, 'select id from public.synapse_workspaces')).toEqual([])
    expect(await records()).toEqual([])
    expect(await edges()).toEqual([])
    for (const table of ['synapse_notion_connections', 'synapse_notion_mappings', 'synapse_notion_records']) {
      expect(await as('service_role', null, `select user_id from public.${table}`)).toEqual([])
    }
  })

  it('returns edges only when both endpoints are visible for the caller’s tenant', async () => {
    const other = await createWorkspace('Another workspace')
    await db.query("insert into public.synapse_workspace_members values ($1, $2, 'member')", [workspaceId, BOB])
    await connect(workspaceId, BOB)
    await connect(other)
    await connect()
    await map(SECOND_SOURCE)
    await apply(await snapshot(SOURCE, workspaceId, BOB), [record(OTHER_USER)], { user: BOB })
    await apply(await snapshot(SOURCE, other), [record(OTHER_WORKSPACE)], { workspace: other })
    await apply(await snapshot(SECOND_SOURCE), [record(SECOND)], { source: SECOND_SOURCE })
    await apply(await snapshot(), [record(FIRST, [SECOND, OTHER_USER, OTHER_WORKSPACE])])

    expect(await edges()).toEqual([{ source_id: FIRST, target_id: SECOND, role: 'related' }])
    expect(await edges(BOB)).toEqual([])
    expect(await edges(BOB, other)).toEqual([])
    expect(await records()).toHaveLength(2)

    await db.query("update public.synapse_notion_mappings set visible_until = now() where source_id = $1", [SECOND_SOURCE])
    expect(await edges()).toEqual([])
    expect(await records()).toEqual([{ notion_id: FIRST, title: 'Synapse task' }])
    const expired = await snapshot(SECOND_SOURCE)
    expect(await apply(expired, [record(SECOND)], { source: SECOND_SOURCE, complete: false })).toBe(false)
    expect(await snapshot(SECOND_SOURCE)).toEqual(expired)
    expect(await apply(expired, [record(SECOND, [FIRST])], { source: SECOND_SOURCE })).toBe(true)

    await db.query("update public.synapse_notion_mappings set visible_until = now() where workspace_id = $1 and user_id = $2 and source_id = $3",
      [workspaceId, ALICE, SOURCE])
    expect(await edges()).toEqual([])
    expect(await records()).toEqual([{ notion_id: SECOND, title: 'Synapse task' }])
  })
})

describe('Synapse OAuth and transactional snapshot ingestion', () => {
  it('allows pending OAuth, consumes only the newest valid state and invalidates old connection snapshots', async () => {
    expect(await map()).toBeNull()
    expect(await begin()).toBe(true)
    expect(await as('authenticated', ALICE, 'select connected_at from public.synapse_notion_connections'))
      .toEqual([{ connected_at: null }])
    expect(await map()).toBeNull()
    const nextState = 'b'.repeat(64)
    expect(await begin(workspaceId, ALICE, nextState)).toBe(true)
    expect(await authorize()).toBe(false)
    expect(await authorize(workspaceId, ALICE, nextState)).toBe(true)
    expect(await authorize(workspaceId, ALICE, nextState)).toBe(false)
    await map()
    await apply(await snapshot(), [record(FIRST)])
    const old = await snapshot()
    await begin()
    await db.exec("update public.synapse_notion_connections set oauth_state_expires_at = now() where oauth_state_hash is not null")
    expect(await authorize()).toBe(false)
    expect(await records()).toHaveLength(1)
    await begin()
    expect(await authorize()).toBe(true)
    const updated = await snapshot()
    expect(updated.connection_revision).not.toBe(old.connection_revision)
    expect(updated.mapping_revision).not.toBe(old.mapping_revision)
    expect(updated.visible_until).toBeNull()
    expect(updated.watermark).toBeNull()
    expect(await apply({ ...updated, connection_revision: old.connection_revision }, [record(FIRST)])).toBe(false)
    expect(await service('synapse_disconnect_notion($1, $2, $3)', [workspaceId, ALICE, old.connection_revision])).toBe(false)
    expect(await snapshot()).toEqual(updated)
    expect(await records()).toEqual([])

    await begin()
    expect(await authorize(workspaceId, ALICE, STATE, SECOND)).toBe(true)
    expect(await snapshot()).toBeUndefined()
    await map()
    expect(await service('synapse_disconnect_notion($1, $2)', [workspaceId, ALICE])).toBe(true)
    expect(await snapshot()).toBeUndefined()
    await connect()
    expect(await apply(updated, [record(FIRST)])).toBe(false)
  })

  it('invalidates only the matching source revision and preserves its mapping for a full refresh', async () => {
    await connect()
    await map(SECOND_SOURCE)
    await apply(await snapshot(), [record(FIRST)])
    await apply(await snapshot(SECOND_SOURCE), [record(SECOND)], { source: SECOND_SOURCE })
    const state = await snapshot()
    const invalidate = 'synapse_invalidate_notion_source($1, $2, $3, $4)'
    expect(await service(invalidate, [workspaceId, ALICE, SECOND_SOURCE, state.mapping_revision])).toBe(false)
    expect(await service(invalidate, [workspaceId, ALICE, SOURCE, state.mapping_revision])).toBe(true)
    expect(await service(invalidate, [workspaceId, ALICE, SOURCE, state.mapping_revision])).toBe(false)
    expect(await apply(state, [record(FIRST)])).toBe(false)
    const invalidated = await snapshot()
    expect(invalidated.watermark).toBeNull()
    expect(invalidated.visible_until).toBeNull()
    expect(await records()).toEqual([{ notion_id: SECOND, title: 'Synapse task' }])
    expect(await apply(invalidated, [record(FIRST)])).toBe(true)
    expect(await records()).toHaveLength(2)
  })

  it('lets one competing mapping revision apply, preserves absent incremental records and deletes on an empty full snapshot', async () => {
    await connect()
    const start = await snapshot()
    expect((await Promise.all([apply(start, [record(FIRST)]), apply(start, [record(FIRST)])])).sort()).toEqual([false, true])
    const current = await snapshot()
    expect(current.mapping_revision).not.toBe(start.mapping_revision)
    expect(current.connection_revision).toBe(start.connection_revision)
    expect(current.watermark).toEqual(new Date(EDITED))

    expect(await apply(current, [record(SECOND)], { complete: false, watermark: NEWER, lease: '20 minutes' })).toBe(true)
    const incremental = await snapshot()
    expect(incremental.visible_until).toEqual(current.visible_until)
    expect(incremental.watermark).toEqual(new Date(NEWER))
    expect(await records()).toHaveLength(2)
    expect(await apply(incremental, [record(SECOND)], { lease: '10 minutes' })).toBe(true)
    const full = await snapshot()
    expect(full.watermark).toEqual(incremental.watermark)
    expect(full.visible_until!.getTime()).toBeGreaterThan(incremental.visible_until!.getTime())
    expect(await records()).toEqual([{ notion_id: SECOND, title: 'Synapse task' }])
    expect(await apply(full, [])).toBe(true)
    expect(await records()).toEqual([])
  })

  it('rolls back an invalid batch and rejects stale or cross-scope revisions after a mapping change', async () => {
    await connect()
    await apply(await snapshot(), [record(FIRST)])
    const state = await snapshot()
    for (const invalid of [
      { ...record(SECOND), workspace_id: OTHER_WORKSPACE },
      { ...record(SECOND), kind: 'product' },
      { ...record(SECOND), relations: [{ property_id: 'no target', role: 'related' }] },
      { ...record(SECOND), relations: [{ property_id: 'bad target', target_id: 'invalid', role: 'related' }] },
      { ...record(SECOND), fields: { summary: [FIRST] } },
      { ...record(SECOND), fields: { relations: FIRST } },
    ]) {
      await expect(apply(state, [{ ...record(FIRST), title: 'Must not commit' }, invalid], { watermark: NEWER }))
        .rejects.toThrow(/does not match mapping|check constraint/)
      expect(await snapshot()).toEqual(state)
      expect(await records()).toEqual([{ notion_id: FIRST, title: 'Synapse task' }])
    }
    await map(SECOND_SOURCE)
    expect(await apply(state, [], { source: SECOND_SOURCE })).toBe(false)
    expect(await apply(state, [], { user: BOB })).toBe(false)
    expect(await apply(state, [], { workspace: OTHER_WORKSPACE })).toBe(false)
    expect(await map()).toBe(state.mapping_revision)
    expect(await map(SOURCE, workspaceId, ALICE, 'product')).not.toBe(state.mapping_revision)
    expect((await snapshot()).visible_until).toBeNull()
    expect(await records()).toEqual([])
    expect(await apply(state, [])).toBe(false)
  })
})
