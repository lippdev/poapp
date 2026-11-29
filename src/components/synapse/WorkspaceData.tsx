import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AlertCircle, Database, ExternalLink, Search } from 'lucide-react'
import type { ReactNode } from 'react'
import { CreateWorkspace } from './CreateWorkspace'
import { SynapseError } from '@/lib/synapse/access'
import { ENTITY_LABEL } from '@/lib/synapse/context'
import type { EntityKind, SynapseRecord } from '@/lib/synapse/entities'
import { loadWorkspace, loadWorkspaceStatus, type LoadedWorkspace } from '@/lib/synapse/workspace'
import './workspace-data.css'

export type WorkspaceSearch = { workspace?: string; product?: string; q?: string; notion?: string }

export function workspaceLink(route: string, workspace: string) {
  return `${route}?workspace=${encodeURIComponent(workspace)}`
}

export async function resolveWorkspace(workspace?: string) {
  try {
    return await loadWorkspace(workspace)
  } catch (error) {
    if (error instanceof SynapseError && error.code === 'not_authenticated') redirect('/auth/login')
    return null
  }
}

export function WorkspacePanel({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="synapse-data">
      <header className="synapse-heading">
        <p>Synapse workspace</p>
        <h1>{title}</h1>
        <div>{description}</div>
      </header>
      {children}
    </div>
  )
}

export function WorkspaceUnavailable({ scope, requested }: { scope: LoadedWorkspace | null; requested?: string }) {
  if (scope === null) return <WorkspaceNotice title="Workspace unavailable">Check the Supabase configuration and apply the Synapse migrations.</WorkspaceNotice>
  if (scope.workspace) return null
  if (requested && scope.workspaces.length) return (
    <WorkspaceNotice title="Workspace unavailable">
      You do not have access to this workspace. <Link className="synapse-text-link" href="/workspace">Go to an available workspace</Link>.
    </WorkspaceNotice>
  )
  return (
    <WorkspaceNotice title="Create your first workspace">
      <p>A workspace separates your product context and Notion connection from other accounts.</p>
      <CreateWorkspace next="/workspace/integrations" />
    </WorkspaceNotice>
  )
}

export function WorkspaceNotice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="synapse-workspace-notice" aria-label={title}>
      <Database aria-hidden size={17} />
      <div><h2>{title}</h2><div>{children}</div></div>
    </section>
  )
}

export function WorkspaceFilters({ scope, records = [], product, query, search = false }: {
  scope: LoadedWorkspace; records?: SynapseRecord[]; product?: string; query?: string; search?: boolean
}) {
  if (!scope.workspace) return null
  const products = records.filter(record => record.kind === 'product')
  return (
    <form method="get" className="synapse-workspace-filters">
      <label>Workspace
        <select name="workspace" defaultValue={scope.workspace.id} className="synapse-input">
          {scope.workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {products.length > 0 && (
        <label>Product
          <select name="product" defaultValue={product ?? ''} className="synapse-input">
            <option value="">All products</option>
            {products.map(record => <option key={record.notion_id} value={record.notion_id}>{record.title}</option>)}
          </select>
        </label>
      )}
      {search && <label>Search<input name="q" defaultValue={query} type="search" maxLength={160} placeholder="Title or mapped content" className="synapse-input" /></label>}
      <button type="submit" className="synapse-button">{search ? <><Search size={14} aria-hidden /> Search</> : 'Apply'}</button>
    </form>
  )
}

export function NotionPageLink({ record, label = 'Open in Notion' }: { record: SynapseRecord; label?: string }) {
  if (!/^https:\/\/www\.notion\.so\/[a-f0-9]{32}$/.test(record.source_url)) return null
  return <a className="synapse-source-link" href={record.source_url} target="_blank" rel="noreferrer">{label}<ExternalLink size={12} aria-hidden /></a>
}

function editedDate(value: string) {
  const date = new Date(value)
  return Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(date) : ''
}

export function WorkspaceRecords({ records, workspace }: { records: SynapseRecord[]; workspace: string }) {
  return (
    <ul className="synapse-records">
      {records.map(record => (
        <li key={record.notion_id}>
          <div>
            <small>{ENTITY_LABEL[record.kind]}</small>
            {record.kind === 'product'
              ? <Link className="synapse-record-title" href={workspaceLink(`/workspace/products/${record.notion_id}`, workspace)}>{record.title}</Link>
              : <h3 className="synapse-record-title">{record.title}</h3>}
            {record.fields.summary && <p className="synapse-record-summary">{record.fields.summary}</p>}
            <div className="synapse-record-meta">
              {record.fields.status && <span>{record.fields.status}</span>}
              {record.fields.priority && <span>{record.fields.priority}</span>}
              {record.fields.due_date && <span>Due {record.fields.due_date}</span>}
              {record.fields.occurred_at && <span>{record.fields.occurred_at}</span>}
            </div>
            {record.fields.acceptance_criteria && <details className="synapse-acceptance"><summary>Acceptance criteria</summary><p>{record.fields.acceptance_criteria}</p></details>}
          </div>
          <div className="synapse-record-source">
            <time dateTime={record.edited_at}>{editedDate(record.edited_at)}</time>
            <NotionPageLink record={record} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function WorkspaceCoverage({ truncated }: { truncated: boolean }) {
  return truncated ? (
    <p className="synapse-coverage"><AlertCircle size={14} aria-hidden /> Showing a limited slice of cached records. Check the source in Notion for the complete list.</p>
  ) : null
}

export function NotionUnavailable({ workspace, connection, mappings = [], activeSourceCount = 0 }: {
  workspace: string
  connection: Awaited<ReturnType<typeof loadWorkspaceStatus>>['connection']
  mappings?: Awaited<ReturnType<typeof loadWorkspaceStatus>>['mappings']
  activeSourceCount?: number
}) {
  if (!connection?.connected_at) return (
    <WorkspaceNotice title="Notion is not connected">
      <p>Connect your own Notion account to view records you have authorized.</p>
      <Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Open integrations</Link>
    </WorkspaceNotice>
  )
  if (mappings.length === 0) return (
    <WorkspaceNotice title="No sources mapped"><Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Map existing data sources</Link> to start viewing product context.</WorkspaceNotice>
  )
  if (activeSourceCount === 0) return (
    <WorkspaceNotice title="No current snapshot">
      The cache is empty or its access window expired. <Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Sync mapped sources</Link> to recheck access.
    </WorkspaceNotice>
  )
  return null
}

export const RECORD_SECTIONS: Record<string, { title: string; description: string; kinds?: EntityKind[] }> = {
  overview: { title: 'Overview', description: 'Products, recent changes and source status in one workspace.' },
  products: { title: 'Products', description: 'Open a product to review its objectives, decisions and related work.', kinds: ['product'] },
  discovery: { title: 'Discovery', description: 'Research and opportunities linked to your products.', kinds: ['discovery'] },
  backlog: { title: 'Backlog', description: 'User stories, tasks and acceptance criteria from your mapped sources.', kinds: ['user_story', 'task', 'acceptance_criterion'] },
  feedbacks: { title: 'Feedbacks', description: 'Customer and stakeholder feedback, with the original context.', kinds: ['feedback'] },
  decisions: { title: 'Decisions', description: 'Trace decisions to the original product record.', kinds: ['decision'] },
  meetings: { title: 'Meetings', description: 'Meeting records and links to their original notes or transcripts.', kinds: ['meeting'] },
  memory: { title: 'Memory', description: 'Product context your team can retrieve without duplicating its source.', kinds: ['memory'] },
  search: { title: 'Search', description: 'Search titles and mapped fields in your visible Notion cache.' },
  workspace: { title: 'Workspace settings', description: 'Choose the workspace you want to work in, or create a separate one.' },
}
