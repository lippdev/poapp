'use client'
import type { RefObject } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { usePathname } from 'next/navigation'
import { LogOut, X } from 'lucide-react'
import { SynapseLogo } from '@/components/brand/SynapseLogo'
import { Button } from '@/components/ui/button'
import { useBreakpoint } from '@/hooks/useBreakpoint'
import { createClient } from '@/lib/supabase/client'
import { WORKSPACE_HOME, WORKSPACE_SECTIONS, workspacePageIsActive } from '@/lib/synapse/navigation'
import { WorkspaceLink } from './WorkspaceLink'

interface SynapseSidebarProps {
  mobileOpen: boolean
  onMobileClose: () => void
  sidebarTrigger: RefObject<HTMLButtonElement | null>
}

export function SynapseSidebar({ mobileOpen, onMobileClose, sidebarTrigger }: SynapseSidebarProps) {
  const pathname = usePathname()
  const { showFullSidebar } = useBreakpoint()
  const authConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

  async function signOut() {
    await createClient().auth.signOut()
    window.location.assign(new URL('/auth/login', window.location.origin))
  }

  const contents = (
    <>
      <div className="synapse-sidebar-brand">
        <WorkspaceLink href={WORKSPACE_HOME} onClick={onMobileClose}>
          <SynapseLogo />
        </WorkspaceLink>
        {!showFullSidebar && (
          <Dialog.Close asChild>
            <Button type="button" variant="ghost" size="icon" aria-label="Fechar navegação">
              <X size={18} aria-hidden="true" />
            </Button>
          </Dialog.Close>
        )}
      </div>
      <nav className="synapse-sidebar-nav" aria-label="Navegação do espaço de trabalho">
        {WORKSPACE_SECTIONS.map(({ label, items }) => (
          <div className="synapse-nav-group" key={label}>
            <h2>{label}</h2>
            <ul>
              {items.map(({ href, icon: Icon, label }) => (
                <li key={href}>
                  <WorkspaceLink href={href} aria-current={workspacePageIsActive(pathname, href) ? 'page' : undefined} onClick={onMobileClose}>
                    <Icon size={16} aria-hidden="true" />
                    {label}
                  </WorkspaceLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <footer className="synapse-sidebar-footer">
        <a href="https://github.com/dotstell/dotstell" target="_blank" rel="noreferrer" title="Código-fonte do projeto original">
          Baseado no Dotstell · AGPL-3.0
        </a>
        {authConfigured && (
          <Button type="button" variant="ghost" size="icon" aria-label="Sair" onClick={signOut}>
            <LogOut size={16} aria-hidden="true" />
          </Button>
        )}
      </footer>
    </>
  )

  if (showFullSidebar) return <aside className="synapse-sidebar">{contents}</aside>

  return (
    <Dialog.Root open={mobileOpen} onOpenChange={open => { if (!open) onMobileClose() }}>
      <Dialog.Overlay className="synapse-drawer-overlay" />
      <Dialog.Content
        className="synapse-sidebar synapse-drawer"
        aria-describedby={undefined}
        onCloseAutoFocus={event => {
          event.preventDefault()
          sidebarTrigger.current?.focus()
        }}
      >
        <Dialog.Title className="sr-only">Navegação do espaço de trabalho</Dialog.Title>
        {contents}
      </Dialog.Content>
    </Dialog.Root>
  )
}
