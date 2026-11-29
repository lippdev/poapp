import { RecordWorkspacePage } from '@/components/synapse/RecordWorkspacePage'
import type { WorkspaceSearch } from '@/components/synapse/WorkspaceData'

export default async function Overview({ searchParams }: { searchParams: Promise<WorkspaceSearch> }) {
  return <RecordWorkspacePage section="overview" filters={await searchParams} />
}
