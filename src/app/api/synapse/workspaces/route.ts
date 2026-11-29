import { readRequestObject, requireSameOrigin, requireSynapseUser, SynapseError } from '@/lib/synapse/access'
import { synapseFailure, synapseJson } from '@/lib/synapse/notion-api'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const input = await readRequestObject(request)
    if (typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 80) {
      throw new SynapseError('bad_request')
    }
    const { db } = await requireSynapseUser()
    const result = await db.rpc('synapse_create_workspace', { p_name: input.name.trim() })
    if (result.error || !result.data) throw new SynapseError('database_unavailable')
    return synapseJson({ id: result.data }, 201)
  } catch (error) {
    return synapseFailure(error)
  }
}
