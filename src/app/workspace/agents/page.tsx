import Link from 'next/link'
import { AgentAccess } from '@/components/synapse/AgentAccess'
import {
  WorkspaceFilters, WorkspaceNotice, WorkspacePanel, WorkspaceUnavailable, resolveWorkspace, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'

export default async function AgentsPage({ searchParams }: { searchParams: Promise<WorkspaceSearch> }) {
  const { workspace } = await searchParams
  const scope = await resolveWorkspace(workspace)
  const title = 'Agents'
  const description = 'Grant an MCP client explicit, read-only access to product context in this workspace.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={workspace} /></WorkspacePanel>
  return (
    <WorkspacePanel title={title} description={description}>
      <WorkspaceFilters scope={scope} />
      <WorkspaceNotice title="Product Ops access">
        <p>This permission reads only records your account can see. It cannot edit Notion or read legacy notes.</p>
        <AgentAccess key={scope.workspace.id} workspaceId={scope.workspace.id} />
      </WorkspaceNotice>
      <p className="text-sm text-[var(--muted-foreground)]">
        Connect your client to <code>/api/mcp</code>. <Link className="synapse-text-link" href="/dashboard" prefetch={false}>Manage or revoke your tokens in the legacy dashboard settings</Link>.
      </p>
    </WorkspacePanel>
  )
}
