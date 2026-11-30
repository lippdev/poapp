import { formatMappedDate, formatUtcDate } from '@/lib/format-pt-br'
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
        <p>Espaço de trabalho do Synapse</p>
        <h1>{title}</h1>
        <div>{description}</div>
      </header>
      {children}
    </div>
  )
}

export function WorkspaceUnavailable({ scope, requested }: { scope: LoadedWorkspace | null; requested?: string }) {
  if (scope === null) return <WorkspaceNotice title="Espaço de trabalho indisponível">Verifique a configuração do Supabase e aplique as migrações do Synapse.</WorkspaceNotice>
  if (scope.workspace) return null
  if (requested && scope.workspaces.length) return (
    <WorkspaceNotice title="Espaço de trabalho indisponível">
      Você não tem acesso a este espaço de trabalho. <Link className="synapse-text-link" href="/workspace">Ir para um espaço de trabalho disponível</Link>.
    </WorkspaceNotice>
  )
  return (
    <WorkspaceNotice title="Crie seu primeiro espaço de trabalho">
      <p>Um espaço de trabalho mantém o contexto de produto e a conexão com o Notion separados de outras contas.</p>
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
      <label>Espaço de trabalho
        <select name="workspace" defaultValue={scope.workspace.id} className="synapse-input">
          {scope.workspaces.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      {products.length > 0 && (
        <label>Produto
          <select name="product" defaultValue={product ?? ''} className="synapse-input">
            <option value="">Todos os produtos</option>
            {products.map(record => <option key={record.notion_id} value={record.notion_id}>{record.title}</option>)}
          </select>
        </label>
      )}
      {search && <label>Buscar<input name="q" defaultValue={query} type="search" maxLength={160} placeholder="Título ou conteúdo mapeado" className="synapse-input" /></label>}
      <button type="submit" className="synapse-button">{search ? <><Search size={14} aria-hidden /> Buscar</> : 'Aplicar'}</button>
    </form>
  )
}

export function NotionPageLink({ record, label = 'Abrir no Notion' }: { record: SynapseRecord; label?: string }) {
  if (!/^https:\/\/www\.notion\.so\/[a-f0-9]{32}$/.test(record.source_url)) return null
  return <a className="synapse-source-link" href={record.source_url} target="_blank" rel="noreferrer">{label}<ExternalLink size={12} aria-hidden /></a>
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
              {record.fields.due_date && <span>Vencimento: {formatMappedDate(record.fields.due_date)}</span>}
              {record.fields.occurred_at && <span>{formatMappedDate(record.fields.occurred_at)}</span>}
            </div>
            {record.fields.acceptance_criteria && <details className="synapse-acceptance"><summary>Critérios de aceitação</summary><p>{record.fields.acceptance_criteria}</p></details>}
          </div>
          <div className="synapse-record-source">
            <time dateTime={record.edited_at}>{formatUtcDate(record.edited_at)}</time>
            <NotionPageLink record={record} />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function WorkspaceCoverage({ truncated }: { truncated: boolean }) {
  return truncated ? (
    <p className="synapse-coverage"><AlertCircle size={14} aria-hidden /> Mostrando apenas parte dos registros em cache. Consulte a fonte no Notion para ver a lista completa.</p>
  ) : null
}

export function NotionUnavailable({ workspace, connection, mappings = [], activeSourceCount = 0 }: {
  workspace: string
  connection: Awaited<ReturnType<typeof loadWorkspaceStatus>>['connection']
  mappings?: Awaited<ReturnType<typeof loadWorkspaceStatus>>['mappings']
  activeSourceCount?: number
}) {
  if (!connection?.connected_at) return (
    <WorkspaceNotice title="Notion não conectado">
      <p>Conecte sua conta do Notion para consultar os registros que você autorizou.</p>
      <Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Abrir integrações</Link>
    </WorkspaceNotice>
  )
  if (mappings.length === 0) return (
    <WorkspaceNotice title="Nenhuma fonte mapeada"><Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Mapeie as fontes de dados existentes</Link> para começar a consultar o contexto dos produtos.</WorkspaceNotice>
  )
  if (activeSourceCount === 0) return (
    <WorkspaceNotice title="Nenhuma cópia atual disponível">
      O cache está vazio ou o prazo de acesso expirou. <Link className="synapse-text-link" href={workspaceLink('/workspace/integrations', workspace)}>Sincronize as fontes mapeadas</Link> para verificar o acesso novamente.
    </WorkspaceNotice>
  )
  return null
}

export const RECORD_SECTIONS: Record<string, { title: string; description: string; kinds?: EntityKind[] }> = {
  overview: { title: 'Visão geral', description: 'Produtos, alterações recentes e estado das fontes em um só lugar.' },
  products: { title: 'Produtos', description: 'Abra um produto para consultar seus objetivos, decisões e trabalho relacionado.', kinds: ['product'] },
  discovery: { title: 'Descoberta', description: 'Pesquisas e oportunidades ligadas aos seus produtos.', kinds: ['discovery'] },
  backlog: { title: 'Backlog', description: 'Histórias de usuário, tarefas e critérios de aceitação das fontes mapeadas.', kinds: ['user_story', 'task', 'acceptance_criterion'] },
  feedbacks: { title: 'Feedback', description: 'Feedback de clientes e partes interessadas, com o contexto original.', kinds: ['feedback'] },
  decisions: { title: 'Decisões', description: 'Consulte as decisões e acesse o registro original do produto.', kinds: ['decision'] },
  meetings: { title: 'Reuniões', description: 'Registros de reuniões e links para as notas ou transcrições originais.', kinds: ['meeting'] },
  memory: { title: 'Memória', description: 'Contexto de produto que a equipe pode consultar sem duplicar a fonte.', kinds: ['memory'] },
  search: { title: 'Buscar', description: 'Busque por títulos e campos mapeados nos registros do Notion visíveis para você.' },
  workspace: { title: 'Configurações do espaço de trabalho', description: 'Escolha em qual espaço quer trabalhar ou crie um novo.' },
}
