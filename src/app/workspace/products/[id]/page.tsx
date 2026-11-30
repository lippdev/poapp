import Link from 'next/link'
import {
  NotionPageLink, NotionUnavailable, WorkspaceCoverage, WorkspaceNotice, WorkspacePanel, WorkspaceRecords, WorkspaceUnavailable,
  resolveWorkspace, workspaceLink, type WorkspaceSearch,
} from '@/components/synapse/WorkspaceData'
import { getProductContext } from '@/lib/synapse/context'
import { canonicalNotionId, type EntityKind } from '@/lib/synapse/entities'
import { loadWorkspaceRecords, loadWorkspaceStatus } from '@/lib/synapse/workspace'

const RELATED_SECTIONS: { title: string; kinds: EntityKind[] }[] = [
  { title: 'Partes interessadas', kinds: ['stakeholder'] },
  { title: 'Memória', kinds: ['memory'] },
  { title: 'Descoberta', kinds: ['discovery'] },
  { title: 'Backlog', kinds: ['user_story', 'task', 'acceptance_criterion'] },
  { title: 'Feedback', kinds: ['feedback'] },
  { title: 'Reuniões', kinds: ['meeting'] },
  { title: 'Decisões', kinds: ['decision'] },
]

export default async function ProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<WorkspaceSearch>
}) {
  const [{ id }, filters] = await Promise.all([params, searchParams])
  const productId = canonicalNotionId(id)
  const scope = await resolveWorkspace(filters.workspace)
  const title = 'Espaço de trabalho de produto'
  const description = 'Contexto do produto e registros relacionados no Notion.'
  if (!scope?.workspace) return <WorkspacePanel title={title} description={description}><WorkspaceUnavailable scope={scope} requested={filters.workspace} /></WorkspacePanel>
  const { workspace } = scope
  let data: Awaited<ReturnType<typeof loadWorkspaceRecords>>
  let status: Awaited<ReturnType<typeof loadWorkspaceStatus>>
  try {
    [data, status] = await Promise.all([loadWorkspaceRecords(scope, productId ?? undefined), loadWorkspaceStatus(scope)])
  } catch {
    return <WorkspacePanel title={title} description={description}><WorkspaceNotice title="Não foi possível carregar o produto">Tente novamente quando a conexão estiver disponível.</WorkspaceNotice></WorkspacePanel>
  }
  const context = productId ? getProductContext(data.records, data.edges, productId) : null
  if (!context) return (
    <WorkspacePanel title={title} description={description}>
      <Link className="synapse-text-link text-sm" href={workspaceLink('/workspace/products', workspace.id)}>Voltar aos produtos</Link>
      <NotionUnavailable workspace={workspace.id} {...status} />
      <WorkspaceNotice title="Produto indisponível">O registro não está nos dados do Notion visíveis neste espaço de trabalho.</WorkspaceNotice>
    </WorkspacePanel>
  )
  const { product, related } = context
  const details = [
    ['Visão', product.fields.summary],
    ['Objetivos', product.fields.objectives],
    ['Contexto de negócio', product.fields.business_context],
    ['Regras de negócio', product.fields.business_rules],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]))
  const activity = [product, ...related].sort((a, b) => Date.parse(b.edited_at) - Date.parse(a.edited_at)).slice(0, 8)
  return (
    <WorkspacePanel title={product.title} description={description}>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <Link className="synapse-text-link" href={workspaceLink('/workspace/products', workspace.id)}>Voltar aos produtos</Link>
        <NotionPageLink record={product} label="Abrir produto no Notion" />
      </div>
      {details.length > 0 && <div className="synapse-product-details">{details.map(([label, value]) => <section key={label}><h2>{label}</h2><p>{value}</p></section>)}</div>}
      {RELATED_SECTIONS.map(section => {
        const records = related.filter(record => section.kinds.includes(record.kind))
        return (
          <section className="synapse-workspace-section" key={section.title}>
            <h2>{section.title}</h2>
            {records.length > 0
              ? <WorkspaceRecords workspace={workspace.id} records={records} />
              : <p className="text-xs text-[var(--muted-foreground)]">Não há registros vinculados nos dados atuais.</p>}
          </section>
        )
      })}
      <section className="synapse-workspace-section">
        <h2>Editados recentemente no Notion</h2>
        <WorkspaceRecords records={activity} workspace={workspace.id} />
      </section>
      <WorkspaceCoverage truncated={data.truncated} />
    </WorkspacePanel>
  )
}
