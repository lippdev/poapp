import { WorkspaceLink } from '@/components/layout/WorkspaceLink'
import { WORKSPACE_HOME } from '@/lib/synapse/navigation'

export default function WorkspaceNotFound() {
  return (
    <div className="synapse-page">
      <header className="synapse-page-heading">
        <h1>Página não encontrada</h1>
        <p>Este endereço não corresponde a uma página do Synapse.</p>
      </header>
      <WorkspaceLink className="synapse-inline-action" href={WORKSPACE_HOME}>Voltar à visão geral</WorkspaceLink>
    </div>
  )
}
