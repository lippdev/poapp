import { createSynapseService, requireMembership, requireSameOrigin, scopeArgs, SynapseError } from '@/lib/synapse/access'
import { synapseFailure, synapseJson } from '@/lib/synapse/notion-api'

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request)
    const scope = await requireMembership(new URL(request.url).searchParams.get('workspace'))
    const result = await createSynapseService().rpc('synapse_disconnect_notion', scopeArgs(scope))
    if (result.error) throw new SynapseError('database_unavailable')
    if (result.data !== true) throw new SynapseError('not_found')
    return synapseJson({ disconnected: true })
  } catch (error) {
    return synapseFailure(error)
  }
}
