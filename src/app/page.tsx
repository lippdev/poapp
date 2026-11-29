import { redirect } from 'next/navigation'
import { WORKSPACE_HOME } from '@/lib/synapse/navigation'

export default function Home() {
  redirect(WORKSPACE_HOME)
}
