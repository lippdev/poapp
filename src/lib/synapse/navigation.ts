import {
  Activity, AudioLines, BookOpen, Bookmark, Bot, Boxes, Compass, FileText, GitPullRequest,
  Inbox, LayoutDashboard, ListTodo, MessageSquareText, Network, Plug, Search, Settings2, Sparkles,
  type LucideIcon,
} from 'lucide-react'

export const WORKSPACE_HOME = '/workspace'
export const WORKSPACE_QUERY_KEY = 'workspace'

interface LegacyDestination {
  href: string
  label: string
}

type WorkspacePage = {
  label: string
  icon: LucideIcon
  description: string
  legacy?: LegacyDestination
} & (
  | { slug: null; href: typeof WORKSPACE_HOME }
  | { slug: string; href: `${typeof WORKSPACE_HOME}/${string}` }
)

function page(
  slug: string,
  label: string,
  icon: LucideIcon,
  description: string,
  legacy?: LegacyDestination,
): WorkspacePage {
  return { slug, href: `${WORKSPACE_HOME}/${slug}`, label, icon, description, legacy }
}

export const WORKSPACE_SECTIONS: ReadonlyArray<{ label: string; items: readonly WorkspacePage[] }> = [
  {
    label: 'Espaço de trabalho',
    items: [
      { slug: null, href: WORKSPACE_HOME, label: 'Visão geral', icon: LayoutDashboard, description: 'Encontre o que precisa no Synapse.' },
      page('inbox', 'Caixa de entrada', Inbox, 'Veja os itens que precisam da sua atenção.'),
      page('search', 'Buscar', Search, 'Encontre informações em todo o espaço de trabalho.', { href: '/search', label: 'Buscar no conteúdo existente' }),
    ],
  },
  {
    label: 'Gestão de produtos',
    items: [
      page('products', 'Produtos', Boxes, 'Organize seu trabalho por produto.'),
      page('discovery', 'Descoberta', Compass, 'Explore problemas dos clientes e oportunidades para seus produtos.'),
      page('backlog', 'Backlog', ListTodo, 'Acompanhe o trabalho a avaliar e priorizar.'),
      page('feedbacks', 'Feedback', MessageSquareText, 'Revise as contribuições de clientes e partes interessadas.'),
      page('decisions', 'Decisões', GitPullRequest, 'Registre o que foi decidido e por quê.'),
    ],
  },
  {
    label: 'Conhecimento',
    items: [
      page('meetings', 'Reuniões', AudioLines, 'Consulte anotações de reuniões e acompanhe os próximos passos.'),
      page('memory', 'Memória', BookOpen, 'Consulte o contexto e o conhecimento registrados pela equipe.', { href: '/notes', label: 'Abrir editor' }),
      page('graph', 'Grafo de conhecimento', Network, 'Explore as conexões entre os registros de conhecimento.', { href: '/graph', label: 'Abrir grafo existente' }),
    ],
  },
  {
    label: 'Automação',
    items: [
      page('agents', 'Agentes', Bot, 'Veja os agentes disponíveis no espaço de trabalho.'),
      page('activity', 'Atividade', Activity, 'Veja o que as automações do espaço de trabalho fizeram.'),
    ],
  },
  {
    label: 'Configurações',
    items: [
      page('integrations', 'Integrações', Plug, 'Gerencie as ferramentas conectadas ao espaço de trabalho.'),
      page('ai-providers', 'Provedores de IA', Sparkles, 'Configure os provedores e modelos usados nos recursos de IA.'),
      page('workspace', 'Espaço de trabalho', Settings2, 'Gerencie as preferências do espaço de trabalho.', { href: '/dashboard', label: 'Abrir o painel e as configurações existentes' }),
    ],
  },
]

export const WORKSPACE_BOTTOM_NAV = WORKSPACE_SECTIONS[0].items

export const WORKSPACE_LEGACY_TOOLS = [
  { href: '/notes', label: 'Editor', icon: FileText, description: 'Crie e edite notas.' },
  { href: '/bookmarks', label: 'Favoritos', icon: Bookmark, description: 'Abra seus links salvos.' },
  { href: '/dashboard', label: 'Espaço de trabalho anterior', icon: LayoutDashboard, description: 'Abra o painel e as configurações existentes.' },
]

const locations = WORKSPACE_SECTIONS.flatMap(section => section.items.map(page => ({ section, page })))

export function getWorkspacePage(slug: string) {
  return locations.find(location => location.page.slug === slug)?.page
}

export function workspacePageIsActive(pathname: string, href: string) {
  const path = pathname.replace(/\/+$/, '')
  return path === href || (href !== WORKSPACE_HOME && path.startsWith(`${href}/`))
}

export function getWorkspaceLocation(pathname: string) {
  return locations.find(({ page }) => workspacePageIsActive(pathname, page.href))
}

export function searchWorkspacePages(query: string) {
  const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
  const words = normalize(query).trim().split(/\s+/)
  return locations.filter(({ section, page }) => {
    const text = `${section.label} ${page.label} ${page.slug ?? ''}`
    const normalized = normalize(text)
    return words.every(word => normalized.includes(word))
  }).map(({ page }) => page)
}

export function withWorkspaceSelection(href: string, workspaceId: string | null) {
  if (!workspaceId || !href.startsWith('/')) return href
  const origin = 'https://synapse.invalid'
  let target: URL
  try {
    target = new URL(href, origin)
  } catch {
    return href
  }
  if (target.origin !== origin) return href
  if (target.pathname !== WORKSPACE_HOME && !target.pathname.startsWith(`${WORKSPACE_HOME}/`)) return href
  if (target.searchParams.has(WORKSPACE_QUERY_KEY)) return href

  target.searchParams.set(WORKSPACE_QUERY_KEY, workspaceId)
  return `${target.pathname}${target.search}${target.hash}`
}
