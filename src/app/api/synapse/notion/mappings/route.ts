import { createSynapseService, readRequestObject, requireId, requireMembership, requireSameOrigin, scopeArgs, SynapseError } from '@/lib/synapse/access'
import { keepNotionMapping, synapseFailure, synapseJson } from '@/lib/synapse/notion-api'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const data = await readRequestObject(request)
    const scope = await requireMembership(data.workspace)
    return synapseJson(await keepNotionMapping(scope, data.mapping, request.signal))
  } catch (error) {
    return synapseFailure(error)
  }
}

export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request)
    const input = new URL(request.url).searchParams
    const scope = await requireMembership(input.get('workspace'))
    const result = await createSynapseService().rpc('synapse_remove_notion_mapping', {
      ...scopeArgs(scope), p_source_id: requireId(input.get('source')),
    })
    if (result.error) throw new SynapseError('database_unavailable')
    if (result.data !== true) throw new SynapseError('not_found')
    return synapseJson({ removed: true })
  } catch (error) {
    return synapseFailure(error)
  }
}
