import { NotionIntegration } from '@/components/synapse/NotionIntegration'
import {
  WorkspaceFilters, WorkspaceNotice, WorkspacePanel, WorkspaceUnavailable, resolveWorkspace, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'
import { readNotionOAuthConfig } from '@/lib/synapse/notion-oauth'
import { loadWorkspaceStatus } from '@/lib/synapse/workspace'

function isConfigured() {
  try {
    readNotionOAuthConfig()
    return Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)
  } catch {
    return false
  }
}

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<WorkspaceSearch> }) {
  const query = await searchParams
  const scope = await resolveWorkspace(query.workspace)
  const title = 'Integrations'
  const description = 'Connect the Notion account whose records you want to view. Access stays read-only.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={query.workspace} /></WorkspacePanel>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    status = await loadWorkspaceStatus(scope)
  } catch {
    return <WorkspacePanel title={title} description={description}><WorkspaceNotice title="Could not load integration settings">Try again once Supabase is available.</WorkspaceNotice></WorkspacePanel>
  }
  return (
    <WorkspacePanel title={title} description={description}>
      <WorkspaceFilters scope={scope} />
      {query.notion === 'not-connected' && <p role="alert" className="text-sm text-[var(--destructive)] mb-3">Notion did not complete authorization. Try connecting again.</p>}
      <NotionIntegration key={scope.workspace.id} workspaceId={scope.workspace.id} configured={isConfigured()} {...status} />
    </WorkspacePanel>
  )
}
