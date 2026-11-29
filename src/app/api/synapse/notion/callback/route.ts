import { createSynapseService, requireMembership, scopeArgs, SynapseError } from '@/lib/synapse/access'
import { synapseFailure, synapseRedirect } from '@/lib/synapse/notion-api'
import { exchangeNotionCode, parseNotionState, readNotionOAuthConfig, sealNotionToken } from '@/lib/synapse/notion-oauth'

export async function GET(request: Request) {
  const input = new URL(request.url).searchParams
  const state = parseNotionState(input.get('state'))
  if (!state) return synapseFailure(new SynapseError('bad_request'))
  try {
    const scope = await requireMembership(state.workspaceId)
    const config = readNotionOAuthConfig()
    const destination = new URL('/workspace/integrations', config.redirectUri)
    destination.searchParams.set('workspace', scope.workspaceId)
    if (!input.get('code') || input.has('error')) {
      destination.searchParams.set('notion', 'not-connected')
      return synapseRedirect(destination)
    }

    const server = createSynapseService()
    const pending = await server.from('synapse_notion_connections').select('workspace_id')
      .eq('workspace_id', scope.workspaceId).eq('user_id', scope.userId)
      .eq('oauth_state_hash', state.hash).gt('oauth_state_expires_at', new Date().toISOString()).maybeSingle()
    if (pending.error) throw new SynapseError('database_unavailable')
    if (!pending.data) throw new SynapseError('bad_request')

    const grant = await exchangeNotionCode(config, input.get('code') ?? '')
    const completion = await server.rpc('synapse_complete_notion_oauth', {
      ...scopeArgs(scope), p_oauth_state_hash: state.hash,
      p_notion_workspace_id: grant.workspaceId, p_notion_workspace_name: grant.name,
      p_encrypted_token: sealNotionToken(grant.token, scope, config.encryptionKey),
    })
    if (completion.error) throw new SynapseError('database_unavailable')
    destination.searchParams.set('notion', completion.data === true ? 'connected' : 'not-connected')
    return synapseRedirect(destination)
  } catch (error) {
    return synapseFailure(error)
  }
}
