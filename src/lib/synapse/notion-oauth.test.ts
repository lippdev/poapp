import { describe, expect, it, vi } from 'vitest'
import {
  exchangeNotionCode, newNotionState, notionAuthorizationUrl, openNotionToken, parseNotionState,
  readNotionOAuthConfig, sealNotionToken,
} from './notion-oauth'

const key = Buffer.alloc(32, 21)
const scope = {
  workspaceId: 'a0000000-0000-4000-8000-000000000001',
  userId: 'b0000000-0000-4000-8000-000000000001',
}
const env = {
  SYNAPSE_NOTION_ENCRYPTION_KEY: key.toString('base64'),
  SYNAPSE_NOTION_CLIENT_ID: 'example-client',
  SYNAPSE_NOTION_CLIENT_SECRET: 'example-secret',
  SYNAPSE_NOTION_REDIRECT_URI: 'http://localhost:3000/api/synapse/notion/callback',
}

describe('Synapse Notion OAuth', () => {
  it('uses a fresh, short-lived state carrying only workspace id and nonce', () => {
    const state = newNotionState(scope.workspaceId, 0)
    expect(parseNotionState(state.value)).toEqual({ workspaceId: scope.workspaceId, hash: state.hash })
    expect(state.expiresAt).toBe('1970-01-01T00:10:00.000Z')
    expect(newNotionState(scope.workspaceId, 0).hash).not.toBe(state.hash)
    expect(parseNotionState(`${state.value}.another`)).toBeNull()
    const url = notionAuthorizationUrl(readNotionOAuthConfig(env), state.value)
    expect(url.origin).toBe('https://api.notion.com')
    expect(url.searchParams.get('owner')).toBe('user')
    expect(url.searchParams.get('state')).toBe(state.value)
    expect(url.toString()).not.toContain(env.SYNAPSE_NOTION_CLIENT_SECRET)
  })

  it('encrypts with a random IV and binds decryption to the authenticated user and workspace', () => {
    const token = 'notion-test-token'
    const sealed = sealNotionToken(token, scope, key)
    expect(sealed).not.toContain(token)
    expect(sealed).not.toBe(sealNotionToken(token, scope, key))
    expect(openNotionToken(sealed, scope, key)).toBe(token)
    expect(() => openNotionToken(sealed, { ...scope, userId: scope.workspaceId }, key)).toThrow('invalid_credential')
    expect(() => openNotionToken(sealed, scope, Buffer.alloc(32, 10))).toThrow('invalid_credential')
  })

  it('requires a secure callback except on loopback and a canonical 32-byte key', () => {
    expect(() => readNotionOAuthConfig({ ...env, SYNAPSE_NOTION_REDIRECT_URI: 'http://example.com/api/synapse/notion/callback' })).toThrow('not_configured')
    expect(() => readNotionOAuthConfig({ ...env, SYNAPSE_NOTION_REDIRECT_URI: 'https://example.com/api/synapse/notion/callback#custom' })).toThrow('not_configured')
    expect(() => readNotionOAuthConfig({ ...env, SYNAPSE_NOTION_ENCRYPTION_KEY: 'not-a-key' })).toThrow('not_configured')
  })

  it('exchanges only at the approved origin and does not expose upstream errors', async () => {
    const config = readNotionOAuthConfig(env)
    const mocked = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
      access_token: 'example-access', workspace_id: scope.workspaceId, workspace_name: 'Workspace',
    })).mockResolvedValueOnce(Response.json({ message: 'upstream-sensitive' }, { status: 400 }))
    await expect(exchangeNotionCode(config, 'example-code', mocked)).resolves.toEqual({
      token: 'example-access', workspaceId: scope.workspaceId, name: 'Workspace',
    })
    expect(mocked).toHaveBeenCalledWith('https://api.notion.com/v1/oauth/token', expect.objectContaining({
      redirect: 'error', cache: 'no-store', method: 'POST',
    }))
    await expect(exchangeNotionCode(config, 'example-code', mocked)).rejects.toThrow(/^oauth_failed$/)
  })
})
