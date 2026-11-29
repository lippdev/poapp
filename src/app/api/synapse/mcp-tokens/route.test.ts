import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { POST } from './route'

const { createClient, getUser, rateLimit, rpc } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  rateLimit: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock('@/lib/supabase/server', () => ({ createClient }))
vi.mock('@/lib/ratelimit', () => ({ rateLimit }))

const ORIGIN = 'https://synapse.example'
const WORKSPACE = '20000000-0000-4000-8000-000000000001'
const TOKEN_ID = '30000000-0000-4000-8000-000000000001'
const USER_ID = '10000000-0000-4000-8000-000000000001'
const VALID_BODY = JSON.stringify({ workspace: WORKSPACE, name: 'My token' })
const PATH = '/api/synapse/mcp-tokens'

function post(body = VALID_BODY, origin: string | null = ORIGIN, headers?: HeadersInit, url = ORIGIN + PATH) {
  const requestHeaders = new Headers({ 'Content-Type': 'application/json', Host: new URL(url).host })
  if (origin !== null) requestHeaders.set('Origin', origin)
  for (const [name, value] of new Headers(headers)) requestHeaders.set(name, value)
  return new NextRequest(url, { method: 'POST', headers: requestHeaders, body })
}

function expectStatus(response: Response, status: number) {
  expect(response.status).toBe(status)
  expect(response.headers.get('Cache-Control')).toBe('no-store')
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('SYNAPSE_APP_ORIGIN', ORIGIN)
  createClient.mockResolvedValue({ auth: { getUser }, rpc })
  getUser.mockResolvedValue({ data: { user: { id: USER_ID } }, error: null })
  rateLimit.mockReturnValue(null)
})

afterEach(() => vi.unstubAllEnvs())

describe('POST /api/synapse/mcp-tokens', () => {
  it.each([null, 'null', 'http://synapse.example', 'https://synapse.example:444', `${ORIGIN}/`, `${ORIGIN}, ${ORIGIN}`, 'https://sub.synapse.example'])('rejects Origin %s before auth or reading the body', async (origin) => {
    const request = post(VALID_BODY, origin)
    const json = vi.spyOn(request, 'json')
    expectStatus(await POST(request), 403)
    expect(createClient).not.toHaveBeenCalled()
    expect(json).not.toHaveBeenCalled()
  })

  it('does not use Host, forwarded headers, or the framework URL as the trusted origin', async () => {
    const origin = 'http://synapse.example'
    const request = post(VALID_BODY, origin, {
      Host: 'synapse.example:80',
      Forwarded: 'host=synapse.example:80;proto=http',
      'X-Forwarded-Host': 'synapse.example',
      'X-Forwarded-Port': '80',
      'X-Forwarded-Proto': 'http',
      'Sec-Fetch-Site': 'same-origin',
    }, origin + PATH)
    expectStatus(await POST(request), 403)
    expect(createClient).not.toHaveBeenCalled()
  })

  it('rejects a browser request from the canonical origin to a different origin', async () => {
    const request = post(VALID_BODY, ORIGIN, { 'Sec-Fetch-Site': 'same-site' }, 'https://alias.synapse.example' + PATH)
    expectStatus(await POST(request), 403)
    expect(createClient).not.toHaveBeenCalled()
  })

  it('rejects a different target authority without Fetch Metadata headers', async () => {
    expectStatus(await POST(post(VALID_BODY, ORIGIN, undefined, 'https://alias.synapse.example' + PATH)), 403)
    expect(createClient).not.toHaveBeenCalled()
  })

  it('fails closed when the production origin is not configured', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SYNAPSE_APP_ORIGIN', undefined)
    expectStatus(await POST(post()), 503)
    expect(createClient).not.toHaveBeenCalled()
  })

  it('checks the authenticated user before applying the rate limit or invoking the RPC', async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: { message: 'private auth details' } })
    const response = await POST(post())
    expectStatus(response, 401)
    expect(await response.json()).toEqual({ error: 'Unauthorized' })
    expect(getUser).toHaveBeenCalledOnce()
    expect(rateLimit).not.toHaveBeenCalled()
    expect(rpc).not.toHaveBeenCalled()
  })

  it('preserves Retry-After on a rate-limited response', async () => {
    rateLimit.mockReturnValue(NextResponse.json({ error: 'Too many requests.' }, {
      status: 429, headers: { 'Retry-After': '30' },
    }))
    const response = await POST(post())
    expectStatus(response, 429)
    expect(response.headers.get('Retry-After')).toBe('30')
    expect(rateLimit).toHaveBeenCalledWith(`synapse-mcp-token-create:${USER_ID}`, 10, 60_000)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each([
    '{',
    'null',
    '[]',
    JSON.stringify({ workspace: 'bad uuid', name: 'My token' }),
    JSON.stringify({ workspace: 42, name: 'My token' }),
    JSON.stringify({ workspace: WORKSPACE, name: '  ' }),
    JSON.stringify({ workspace: WORKSPACE, name: 'x'.repeat(61) }),
    JSON.stringify({ workspace: WORKSPACE, name: '\0' }),
    JSON.stringify({ workspace: WORKSPACE, name: '\uD800' }),
    JSON.stringify({ workspace: WORKSPACE, name: 42 }),
    JSON.stringify({ workspace: WORKSPACE }),
  ])('rejects invalid JSON payload %s without invoking the RPC', async (body) => {
    expectStatus(await POST(post(body)), 400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it('rejects a non-JSON content type even if its body parses as JSON', async () => {
    expectStatus(await POST(post(VALID_BODY, ORIGIN, { 'Content-Type': 'text/plain' })), 400)
    expect(rpc).not.toHaveBeenCalled()
  })

  it.each(['x', '🚀'.repeat(60)])('returns one raw token with allowlisted metadata for a valid name', async (name) => {
    const created_at = '2026-11-01T00:00:00Z'
    const expires_at = '2027-01-30T00:00:00Z'
    rpc.mockImplementation(async (_function: string, params: { p_prefix: string; p_token_hash: string }) => ({
      data: {
        id: TOKEN_ID, workspace: WORKSPACE, scope: 'synapse', name, prefix: params.p_prefix, created_at, expires_at,
        token_hash: params.p_token_hash, token: 'unexpected data from the database',
      },
      error: null,
    }))
    const request = post(JSON.stringify({ workspace: WORKSPACE, name: ` \t${name}\n ` }), ORIGIN, {
      'Content-Type': 'application/json; charset=utf-8', Host: 'synapse.example', 'X-Forwarded-Host': 'bogus.example',
    }, 'http://internal:3000' + PATH)
    const response = await POST(request)
    expectStatus(response, 201)
    const { token, ...metadata } = await response.json()
    expect(token).toMatch(/^syn_[a-zA-Z0-9_-]{43}$/)
    expect(rpc).toHaveBeenCalledExactlyOnceWith('synapse_mcp_create_token', {
      p_workspace_id: WORKSPACE,
      p_name: name,
      p_token_hash: createHash('sha256').update(token).digest('hex'),
      p_prefix: token.slice(0, 8),
    })
    expect(metadata).toEqual({ id: TOKEN_ID, workspace: WORKSPACE, scope: 'synapse', name, prefix: token.slice(0, 8), created_at, expires_at })
  })

  it.each([
    ['42501', 403, 'You cannot create a token for this workspace.'],
    ['22023', 400, 'Invalid token request.'],
    ['23514', 409, 'Maximum number of active tokens reached. Revoke one first.'],
    ['PGRST202', 503, 'Synapse MCP token issuance is unavailable.'],
    ['42883', 503, 'Synapse MCP token issuance is unavailable.'],
    ['23505', 500, 'Could not create the token.'],
  ])('maps SQL code %s without exposing Supabase details', async (code, status, message) => {
    rpc.mockResolvedValue({ data: null, error: { code, message: 'private details', details: 'sensitive', hint: 'internal' } })
    const response = await POST(post())
    expectStatus(response, status)
    expect(await response.json()).toEqual({ error: message })
  })

  it('fails closed if the RPC returns no metadata', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    const response = await POST(post())
    expectStatus(response, 500)
    expect(await response.json()).toEqual({ error: 'Could not create the token.' })
  })

  it('does not expose thrown failures', async () => {
    rpc.mockRejectedValue(new Error('private details'))
    const response = await POST(post())
    expectStatus(response, 500)
    expect(await response.json()).toEqual({ error: 'Could not create the token.' })
  })
})
