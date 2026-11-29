'use client'
import type { ComponentProps } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { withWorkspaceSelection, WORKSPACE_QUERY_KEY } from '@/lib/synapse/navigation'

export function WorkspaceLink({ href, ...props }: Omit<ComponentProps<typeof Link>, 'href'> & { href: string }) {
  const workspace = useSearchParams().get(WORKSPACE_QUERY_KEY)
  return <Link href={withWorkspaceSelection(href, workspace)} {...props} />
}
