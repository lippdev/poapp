import { AppLayout } from '@/components/layout/AppLayout'

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return <AppLayout variant="synapse">{children}</AppLayout>
}
