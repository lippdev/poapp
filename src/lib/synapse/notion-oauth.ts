import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { canonicalNotionId } from './entities'

const CALLBACK = '/api/synapse/notion/callback'
const NOTION_VERSION = '2026-03-11'
const NOTION_AUTH = 'https://api.notion.com/v1/oauth'
const STATE_TTL_MS = 10 * 60 * 1000

interface NotionOAuthConfig {
  clientId: string
  clientSecret: string
  redirectUri: string
  encryptionKey: Buffer
}

export class NotionOAuthError extends Error {
  constructor(public code: 'not_configured' | 'oauth_failed' | 'invalid_credential') {
    super(code)
  }
}

export function readNotionOAuthConfig(env: Record<string, string | undefined> = process.env): NotionOAuthConfig {
  const { SYNAPSE_NOTION_CLIENT_ID: clientId, SYNAPSE_NOTION_CLIENT_SECRET: clientSecret,
    SYNAPSE_NOTION_REDIRECT_URI: redirectUri, SYNAPSE_NOTION_ENCRYPTION_KEY: encodedKey } = env
  if (!clientId || !clientSecret || !redirectUri || !encodedKey) throw new NotionOAuthError('not_configured')
  let url: URL
  try { url = new URL(redirectUri) } catch { throw new NotionOAuthError('not_configured') }
  const secure = url.protocol === 'https:' ||
    (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  if (!secure || url.pathname !== CALLBACK || url.username || url.password || url.search || url.hash) {
    throw new NotionOAuthError('not_configured')
  }
  const encryptionKey = Buffer.from(encodedKey, 'base64')
  if (encryptionKey.length !== 32 || encryptionKey.toString('base64') !== encodedKey) {
    throw new NotionOAuthError('not_configured')
  }
  return { clientId, clientSecret, redirectUri, encryptionKey }
}

const digestState = (value: string) => createHash('sha256').update(value).digest('hex')

export function newNotionState(workspace: string, clock = Date.now()) {
  const id = canonicalNotionId(workspace)
  if (!id) throw new NotionOAuthError('oauth_failed')
  const value = `${id}.${randomBytes(32).toString('base64url')}`
  return { value, hash: digestState(value), expiresAt: new Date(clock + STATE_TTL_MS).toISOString() }
}

export function parseNotionState(value: string | null) {
  if (!value) return null
  const [workspace, nonce, tail] = value.split('.')
  const workspaceId = canonicalNotionId(workspace)
  if (!workspaceId || nonce == null || !/^[\w-]{43}$/.test(nonce) || tail !== undefined) return null
  return { workspaceId, hash: digestState(value) }
}

export function notionAuthorizationUrl(config: NotionOAuthConfig, state: string) {
  const url = new URL(`${NOTION_AUTH}/authorize`)
  url.search = new URLSearchParams({
    client_id: config.clientId, redirect_uri: config.redirectUri,
    response_type: 'code', owner: 'user', state,
  }).toString()
  return url
}

interface CredentialScope { workspaceId: string; userId: string }

function associatedData(scope: CredentialScope) {
  return Buffer.from(`synapse-notion:v1:${scope.workspaceId}:${scope.userId}`)
}

export function sealNotionToken(token: string, scope: CredentialScope, key: Buffer) {
  if (!/^[!-~]{1,4096}$/.test(token)) throw new NotionOAuthError('invalid_credential')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(associatedData(scope))
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()])
  return ['v1', iv, cipher.getAuthTag(), encrypted].map(value => typeof value === 'string' ? value : value.toString('base64url')).join('.')
}

export function openNotionToken(payload: string, scope: CredentialScope, key: Buffer) {
  try {
    const parts = payload.split('.')
    if (parts.length !== 4 || parts[0] !== 'v1' || payload.length > 5600) throw new Error()
    const [iv, tag, encrypted] = parts.slice(1).map(value => Buffer.from(value, 'base64url'))
    if (iv.length !== 12 || tag.length !== 16 || !encrypted.length) throw new Error()
    const decipher = createDecipheriv('aes-256-gcm', key, iv)
    decipher.setAAD(associatedData(scope))
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8')
  } catch {
    throw new NotionOAuthError('invalid_credential')
  }
}

export async function exchangeNotionCode(config: NotionOAuthConfig, code: string, fetcher = fetch) {
  if (!code || code.length > 2048) throw new NotionOAuthError('oauth_failed')
  try {
    const response = await fetcher(`${NOTION_AUTH}/token`, {
      method: 'POST', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: {
        Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/json', 'Notion-Version': NOTION_VERSION,
      },
      body: JSON.stringify({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri }),
    })
    if (!response.ok) throw new NotionOAuthError('oauth_failed')
    const raw: unknown = await response.json()
    if (!raw || typeof raw !== 'object') throw new NotionOAuthError('oauth_failed')
    const result = raw as Record<string, unknown>
    const workspaceId = canonicalNotionId(result.workspace_id)
    const token = result.access_token
    if (!workspaceId || typeof token !== 'string' || !/^[!-~]{1,4096}$/.test(token)) {
      throw new NotionOAuthError('oauth_failed')
    }
    const name = typeof result.workspace_name === 'string' ? result.workspace_name.trim().slice(0, 160) : ''
    return { token, workspaceId, name }
  } catch {
    throw new NotionOAuthError('oauth_failed')
  }
}
