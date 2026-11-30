import ProductGraph from '@/components/synapse/ProductGraph'
import {
  NotionUnavailable, WorkspaceCoverage, WorkspaceFilters, WorkspaceNotice, WorkspacePanel, WorkspaceUnavailable,
  resolveWorkspace, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'
import { loadWorkspaceRecords, loadWorkspaceStatus } from '@/lib/synapse/workspace'

export default async function GraphPage({ searchParams }: { searchParams: Promise<WorkspaceSearch> }) {
  const { workspace } = await searchParams
  const scope = await resolveWorkspace(workspace)
  const title = 'Grafo de conhecimento'
  const description = 'Explore as relações mapeadas no Notion. O grafo não modifica a fonte.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={workspace} /></WorkspacePanel>
  let data: Awaited<ReturnType<typeof loadWorkspaceRecords>>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    [data, status] = await Promise.all([loadWorkspaceRecords(scope), loadWorkspaceStatus(scope)])
  } catch {
    return <WorkspacePanel title={title} description={description}><WorkspaceNotice title="Não foi possível carregar o grafo">Tente novamente. As relações ficam ocultas quando não é possível verificar o acesso.</WorkspaceNotice></WorkspacePanel>
  }
  return (
    <WorkspacePanel title={title} description={description}>
      <WorkspaceFilters scope={scope} />
      <NotionUnavailable workspace={scope.workspace.id} {...status} />
      {data.records.length > 0 && <ProductGraph records={data.records} edges={data.edges} />}
      <WorkspaceCoverage truncated={data.truncated} />
    </WorkspacePanel>
  )
}
