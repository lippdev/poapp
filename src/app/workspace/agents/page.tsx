import Link from 'next/link'
import { AgentAccess } from '@/components/synapse/AgentAccess'
import {
  WorkspaceFilters, WorkspaceNotice, WorkspacePanel, WorkspaceUnavailable, resolveWorkspace, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'

export default async function AgentsPage({ searchParams }: { searchParams: Promise<WorkspaceSearch> }) {
  const { workspace } = await searchParams
  const scope = await resolveWorkspace(workspace)
  const title = 'Agentes'
  const description = 'Conceda a um cliente MCP acesso explícito e somente leitura ao contexto de produto deste espaço.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={workspace} /></WorkspacePanel>
  return (
    <WorkspacePanel title={title} description={description}>
      <WorkspaceFilters scope={scope} />
      <WorkspaceNotice title="Acesso de Product Ops">
        <p>Esta permissão dá acesso apenas aos registros visíveis para a sua conta. Ela não permite editar o Notion nem ler notas do painel anterior.</p>
        <AgentAccess key={scope.workspace.id} workspaceId={scope.workspace.id} />
      </WorkspaceNotice>
      <p className="text-sm text-[var(--muted-foreground)]">
        Conecte o cliente a <code>/api/mcp</code>. <Link className="synapse-text-link" href="/dashboard" prefetch={false}>Gerencie ou revogue seus tokens nas configurações do painel anterior</Link>.
      </p>
    </WorkspacePanel>
  )
}
