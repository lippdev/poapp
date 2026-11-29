import { createSynapseService, requireMembership, requireSameOrigin, scopeArgs, SynapseError } from '@/lib/synapse/access'
import { synapseFailure, synapseRedirect } from '@/lib/synapse/notion-api'
import { newNotionState, notionAuthorizationUrl, readNotionOAuthConfig } from '@/lib/synapse/notion-oauth'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    if (Number(request.headers.get('content-length')) > 2048) throw new SynapseError('bad_request')
    const scope = await requireMembership((await request.formData()).get('workspace'))
    const config = readNotionOAuthConfig()
    const state = newNotionState(scope.workspaceId)
    const result = await createSynapseService().rpc('synapse_begin_notion_oauth', {
      ...scopeArgs(scope), p_oauth_state_hash: state.hash, p_oauth_state_expires_at: state.expiresAt,
    })
    if (result.error) throw new SynapseError('database_unavailable')
    if (result.data !== true) throw new SynapseError('not_found')
    return synapseRedirect(notionAuthorizationUrl(config, state.value))
  } catch (error) {
    return synapseFailure(error)
  }
}
