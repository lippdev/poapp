import Link from 'next/link'
import {
  NotionPageLink, NotionUnavailable, WorkspaceCoverage, WorkspaceNotice, WorkspacePanel, WorkspaceRecords, WorkspaceUnavailable,
  resolveWorkspace, workspaceLink, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'
import { getProductContext } from '@/lib/synapse/context'
import { canonicalNotionId, type EntityKind } from '@/lib/synapse/entities'
import { loadWorkspaceRecords, loadWorkspaceStatus } from '@/lib/synapse/workspace'

const RELATED_SECTIONS: { title: string; kinds: EntityKind[] }[] = [
  { title: 'Stakeholders', kinds: ['stakeholder'] },
  { title: 'Memory', kinds: ['memory'] },
  { title: 'Discovery', kinds: ['discovery'] },
  { title: 'Backlog', kinds: ['user_story', 'task', 'acceptance_criterion'] },
  { title: 'Feedbacks', kinds: ['feedback'] },
  { title: 'Meetings', kinds: ['meeting'] },
  { title: 'Decisions', kinds: ['decision'] },
]

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<WorkspaceSearch>
}) {
  const [{ id }, filters] = await Promise.all([params, searchParams])
  const productId = canonicalNotionId(id)
  const scope = await resolveWorkspace(filters.workspace)
  const title = 'Product workspace'
  const description = 'Product context and related records from Notion.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={filters.workspace} /></WorkspacePanel>
  const { workspace } = scope
  let data: Awaited<ReturnType<typeof loadWorkspaceRecords>>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    [data, status] = await Promise.all([loadWorkspaceRecords(scope, productId ?? undefined), loadWorkspaceStatus(scope)])
  } catch {
    return <WorkspacePanel title={title} description={description}><WorkspaceNotice title="Could not load product">Try again once the connection is available.</WorkspaceNotice></WorkspacePanel>
  }
  const context = productId ? getProductContext(data.records, data.edges, productId) : null
  if (!context) return (
    <WorkspacePanel title={title} description={description}>
      <Link className="synapse-text-link text-sm" href={workspaceLink('/workspace/products', workspace.id)}>Back to products</Link>
      <NotionUnavailable workspace={workspace.id} {...status} />
      <WorkspaceNotice title="Product not available">This record was not found in this workspace’s visible Notion snapshot.</WorkspaceNotice>
    </WorkspacePanel>
  )
  const { product, related } = context
  const details = [
    ['Vision', product.fields.summary],
    ['Objectives', product.fields.objectives],
    ['Business context', product.fields.business_context],
    ['Business rules', product.fields.business_rules],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]))
  const activity = [product, ...related].sort((a, b) => Date.parse(b.edited_at) - Date.parse(a.edited_at)).slice(0, 8)
  return (
    <WorkspacePanel title={product.title} description={description}>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Link className="synapse-text-link" href={workspaceLink('/workspace/products', workspace.id)}>Back to products</Link>
        <NotionPageLink record={product} label="Open product in Notion" />
      </div>
      {details.length > 0 && <div className="synapse-product-details">{details.map(([label, value]) => <section key={label}><h2>{label}</h2><p>{value}</p></section>)}</div>}
      {RELATED_SECTIONS.map(section => {
        const records = related.filter(record => section.kinds.includes(record.kind))
        return (
          <section className="synapse-workspace-section" key={section.title}>
            <h2>{section.title}</h2>
            {records.length > 0
              ? <WorkspaceRecords workspace={workspace.id} records={records} />
              : <p className="text-xs text-[var(--muted-foreground)]">No linked records in the current snapshot.</p>}
          </section>
        )
      })}
      <section className="synapse-workspace-section">
        <h2>Recently edited in Notion</h2>
        <WorkspaceRecords records={activity} workspace={workspace.id} />
      </section>
      <WorkspaceCoverage truncated={data.truncated} />
    </WorkspacePanel>
  )
}
