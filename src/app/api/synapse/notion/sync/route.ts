import { readRequestObject, requireMembership, requireSameOrigin } from '@/lib/synapse/access'
import { syncMappedSource, synapseFailure, synapseJson } from '@/lib/synapse/notion-api'

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const input = await readRequestObject(request)
    const scope = await requireMembership(input.workspace)
    return synapseJson(await syncMappedSource(scope, input.source, input.full === true, request.signal))
  } catch (error) {
    return synapseFailure(error)
  }
}
