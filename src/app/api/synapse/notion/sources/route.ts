import { requireMembership } from '@/lib/synapse/access'
import { listNotionSources, synapseFailure, synapseJson } from '@/lib/synapse/notion-api'

export async function GET(request: Request) {
  try {
    const input = new URL(request.url).searchParams
    const scope = await requireMembership(input.get('workspace'))
    return synapseJson(await listNotionSources(scope, input.get('query'), request.signal))
  } catch (error) {
    return synapseFailure(error)
  }
}
