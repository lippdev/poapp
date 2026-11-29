import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  NotionUnavailable, RECORD_SECTIONS, WorkspaceCoverage, WorkspaceFilters, WorkspaceNotice, WorkspacePanel,
  WorkspaceRecords, WorkspaceUnavailable, resolveWorkspace, workspaceLink, type WorkspaceSearch,
} from './WorkspaceData'
import { CreateWorkspace } from './CreateWorkspace'
import { listRecords, selectWorkspaceProduct } from '@/lib/synapse/context'
import { canonicalNotionId } from '@/lib/synapse/entities'
import { loadWorkspaceRecords, loadWorkspaceStatus } from '@/lib/synapse/workspace'
import { WORKSPACE_LEGACY_TOOLS } from '@/lib/synapse/navigation'

export async function RecordWorkspacePage({ section, filters }: { section: string; filters: WorkspaceSearch }) {
  const page = RECORD_SECTIONS[section]
  const overview = section === 'overview'
  const scope = await resolveWorkspace(filters.workspace)
  if (!scope?.workspace) return (
    <WorkspacePanel {...page}>
      <WorkspaceUnavailable scope={scope} requested={filters.workspace} />
      {overview && <LegacyTools />}
    </WorkspacePanel>
  )
  const workspace = scope.workspace
  if (section === 'workspace') return (
    <WorkspacePanel {...page}>
      <WorkspaceFilters scope={scope} />
      <WorkspaceNotice title="Add a separate workspace"><CreateWorkspace /></WorkspaceNotice>
    </WorkspacePanel>
  )
  const requestedProduct = canonicalNotionId(filters.product) ?? undefined
  let data: Awaited<ReturnType<typeof loadWorkspaceRecords>>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    [data, status] = await Promise.all([loadWorkspaceRecords(scope, requestedProduct), loadWorkspaceStatus(scope)])
  } catch {
    return <WorkspacePanel {...page}><WorkspaceNotice title="Could not load records">Try again. No cached record is shown while access could not be checked.</WorkspaceNotice></WorkspacePanel>
  }
  const selected = selectWorkspaceProduct(data.records, requestedProduct)
  const query = typeof filters.q === 'string' ? filters.q.slice(0, 160) : undefined
  if (filters.product && !selected) {
    const args = new URLSearchParams({ workspace: workspace.id })
    if (query) args.set('q', query)
    redirect(`${overview ? '/workspace' : `/workspace/${section}`}?${args}`)
  }
  const results = listRecords(data.records, data.edges, { kinds: page.kinds, productId: selected, query })
    .sort((a, b) => Date.parse(b.edited_at) - Date.parse(a.edited_at))
  const connected = Boolean(status.connection?.connected_at)
  const currentSources = status.activeSourceCount
  return (
    <WorkspacePanel {...page}>
      <WorkspaceFilters scope={scope} records={data.records} product={selected} query={query} search={section === 'search'} />
      {overview && connected && (
        <div className="synapse-overview-strip">
          <div><small>Notion sources</small><strong>{currentSources} / {status.mappings.length} current</strong></div>
          <div><small>Products in this view</small><strong>{results.filter(record => record.kind === 'product').length}</strong></div>
          <div><small>Connection</small><strong>Read-only</strong></div>
          <Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace.id)}>Manage sources</Link>
        </div>
      )}
      <NotionUnavailable workspace={workspace.id} {...status} />
      {results.length > 0 && (
        <section className="synapse-workspace-section">
          {overview && <h2>Recently edited in Notion</h2>}
          <WorkspaceRecords records={results.slice(0, overview ? 12 : 400)} workspace={workspace.id} />
        </section>
      )}
      {!results.length && currentSources > 0 && <WorkspaceNotice title="No matching records">Try another workspace or change the filters. Only visible, mapped Notion records appear here.</WorkspaceNotice>}
      <WorkspaceCoverage truncated={data.truncated} />
      {overview && <LegacyTools />}
    </WorkspacePanel>
  )
}

function LegacyTools() {
  return (
    <section className="synapse-workspace-section">
      <h2>Internal tools</h2>
      <div className="flex flex-wrap gap-4 text-sm text-[var(--muted-foreground)]">
        {WORKSPACE_LEGACY_TOOLS.map(tool => <Link key={tool.href} href={tool.href} className="synapse-text-link">{tool.label}</Link>)}
      </div>
    </section>
  )
}
