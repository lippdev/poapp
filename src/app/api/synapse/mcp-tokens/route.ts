import { type NextRequest, NextResponse } from 'next/server'
import { generateToken } from '@/lib/mcp/token'
import { rateLimit } from '@/lib/ratelimit'
import { createClient } from '@/lib/supabase/server'

const NO_STORE = { 'Cache-Control': 'no-store' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TOKEN_NAME = /^[\s\S]{1,60}$/u

function errorResponse(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: NO_STORE })
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get('Origin')
  const fetchSite = request.headers.get('Sec-Fetch-Site')
  const appOrigin = process.env.SYNAPSE_APP_ORIGIN ?? (
    process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000'
  )
  const authority = /^https?:\/\/([^/?#]+)$/.exec(appOrigin)?.[1]
  if (!authority) return errorResponse(503, 'Synapse MCP token issuance is unavailable.')
  if (origin !== appOrigin || request.headers.get('Host') !== authority || (fetchSite !== null && fetchSite !== 'same-origin')) {
    return errorResponse(403, 'Forbidden origin')
  }

  try {
    const supabase = await createClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) return errorResponse(401, 'Unauthorized')

    const limited = rateLimit(`synapse-mcp-token-create:${user.id}`, 10, 60_000)
    if (limited) {
      limited.headers.set('Cache-Control', NO_STORE['Cache-Control'])
      return limited
    }

    const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase()
    if (contentType !== 'application/json') return errorResponse(400, 'Expected a JSON request body.')

    const body: unknown = await request.json().catch(() => null)
    if (!body || typeof body !== 'object' || !('workspace' in body) || !('name' in body)) {
      return errorResponse(400, 'Invalid token request.')
    }
    const { workspace } = body
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (typeof workspace !== 'string' || !UUID.test(workspace)) return errorResponse(400, 'Invalid workspace ID.')
    if (!TOKEN_NAME.test(name) || !name.isWellFormed() || name.includes('\0')) {
      return errorResponse(400, 'Give the token a valid name of 1 to 60 characters.')
    }

    const { token, hash, prefix } = generateToken('synapse')
    const { data, error } = await supabase.rpc('synapse_mcp_create_token', {
      p_workspace_id: workspace,
      p_name: name,
      p_token_hash: hash,
      p_prefix: prefix,
    })

    if (error) {
      switch (error.code) {
        case '42501': return errorResponse(403, 'You cannot create a token for this workspace.')
        case '22023': return errorResponse(400, 'Invalid token request.')
        case '23514': return errorResponse(409, 'Maximum number of active tokens reached. Revoke one first.')
        case 'PGRST202':
        case '42883': return errorResponse(503, 'Synapse MCP token issuance is unavailable.')
        default: return errorResponse(500, 'Could not create the token.')
      }
    }

    if (typeof data?.id !== 'string') return errorResponse(500, 'Could not create the token.')
    return NextResponse.json(
      { token, id: data.id, workspace: data.workspace, scope: data.scope, name, prefix, created_at: data.created_at, expires_at: data.expires_at },
      { status: 201, headers: NO_STORE },
    )
  } catch {
    return errorResponse(500, 'Could not create the token.')
  }
}
