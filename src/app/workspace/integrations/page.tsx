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
  const title = 'Integrações'
  const description = 'Conecte a conta do Notion com os registros que você quer consultar. O acesso é somente leitura.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={query.workspace} /></WorkspacePanel>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    status = await loadWorkspaceStatus(scope)
  } catch {
    return <WorkspacePanel title={title} description={description}><WorkspaceNotice title="Não foi possível carregar as configurações da integração">Tente novamente quando o Supabase estiver disponível.</WorkspaceNotice></WorkspacePanel>
  }
  return (
    <WorkspacePanel title={title} description={description}>
      <WorkspaceFilters scope={scope} />
      {query.notion === 'not-connected' && <p role="alert" className="text-sm text-[var(--destructive)] mb-3">O Notion não concluiu a autorização. Tente conectar novamente.</p>}
      <NotionIntegration key={scope.workspace.id} workspaceId={scope.workspace.id} configured={isConfigured()} {...status} />
    </WorkspacePanel>
  )
}
