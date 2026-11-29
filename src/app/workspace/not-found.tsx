import { WorkspaceLink } from '@/components/layout/WorkspaceLink'
import { WORKSPACE_HOME } from '@/lib/synapse/navigation'

export default function WorkspaceNotFound() {
  return (
    <div className="synapse-page">
      <header className="synapse-page-heading">
        <h1>Page not found</h1>
        <p>This address doesn’t match a page in Synapse.</p>
      </header>
      <WorkspaceLink className="synapse-inline-action" href={WORKSPACE_HOME}>Back to Overview</WorkspaceLink>
    </div>
  )
}
