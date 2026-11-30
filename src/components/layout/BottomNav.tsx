'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, FileText, Bookmark, CheckSquare, Users, Menu } from 'lucide-react'
import { WORKSPACE_BOTTOM_NAV, workspacePageIsActive } from '@/lib/synapse/navigation'
import { WorkspaceLink } from './WorkspaceLink'

const NAV_ITEMS = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Painel', exact: true  },
  { href: '/notes',     icon: FileText,        label: 'Notas',     exact: false },
  { href: '/bookmarks', icon: Bookmark,        label: 'Favoritos', exact: false },
  { href: '/tasks',     icon: CheckSquare,     label: 'Tarefas',     exact: false },
  { href: '/people',    icon: Users,           label: 'Pessoas',    exact: false },
]

export function BottomNav({ synapse, menuOpen, onMenuOpen }: {
  synapse: boolean
  menuOpen: boolean
  onMenuOpen: (event: React.MouseEvent<HTMLButtonElement>) => void
}) {
  const pathname = usePathname()
  const items = synapse ? WORKSPACE_BOTTOM_NAV : NAV_ITEMS
  const NavLink = synapse ? WorkspaceLink : Link

  return (
    <nav aria-label="Navegação rápida" className="bottom-nav" style={{
      position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 60,
      minHeight: 56, paddingBottom: 'env(safe-area-inset-bottom)',
      backgroundColor: 'var(--card)',
      borderTop: '1px solid var(--border)',
      display: 'flex', alignItems: 'stretch',
    }}>
      <button
          type="button"
          aria-label={synapse ? 'Abrir navegação' : 'Abrir menu'}
          aria-haspopup={synapse ? 'dialog' : undefined}
          aria-expanded={menuOpen}
          onClick={onMenuOpen}
          style={{
            flex: 1,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            gap: 3,
            backgroundColor: 'transparent',
            color: 'var(--muted-foreground)',
            border: 'none',
            cursor: 'pointer',
            touchAction: 'manipulation',
            padding: 0,
          }}
        >
          <Menu size={20} />
          <span style={{ fontSize: 10, fontWeight: 400, lineHeight: 1 }}>Menu</span>
        </button>
      {items.map(item => {
        const { href, icon: Icon, label } = item
        const active = synapse ? workspacePageIsActive(pathname, href) : ('exact' in item && item.exact ? pathname === href : pathname.startsWith(href))
        return (
          <NavLink
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            style={{
              flex: 1,
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              gap: 3,
              textDecoration: 'none',
              backgroundColor: active ? 'color-mix(in srgb, var(--primary) 8%, transparent)' : 'transparent',
              color: active ? 'var(--primary)' : 'var(--muted-foreground)',
              touchAction: 'manipulation',
            }}
          >
            <Icon size={20} />
            <span style={{ fontSize: 10, fontWeight: active ? 600 : 400, lineHeight: 1 }}>{label}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
