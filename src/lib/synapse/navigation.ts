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
    label: 'Workspace',
    items: [
      { slug: null, href: WORKSPACE_HOME, label: 'Overview', icon: LayoutDashboard, description: 'Find your way around Synapse.' },
      page('inbox', 'Inbox', Inbox, 'Review incoming items that need your attention.'),
      page('search', 'Search', Search, 'Find information across your workspace.', { href: '/search', label: 'Search existing content' }),
    ],
  },
  {
    label: 'Product Management',
    items: [
      page('products', 'Products', Boxes, 'Organize your work by product.'),
      page('discovery', 'Discovery', Compass, 'Explore customer problems and product opportunities.'),
      page('backlog', 'Backlog', ListTodo, 'Keep track of work to consider and prioritize.'),
      page('feedbacks', 'Feedbacks', MessageSquareText, 'Review input from customers and stakeholders.'),
      page('decisions', 'Decisions', GitPullRequest, 'Keep a record of what was decided and why.'),
    ],
  },
  {
    label: 'Knowledge',
    items: [
      page('meetings', 'Meetings', AudioLines, 'Review meeting notes and follow-ups.'),
      page('memory', 'Memory', BookOpen, 'Revisit context and knowledge captured by your team.', { href: '/notes', label: 'Open Editor' }),
      page('graph', 'Knowledge Graph', Network, 'Explore connections between pieces of knowledge.', { href: '/graph', label: 'Open existing graph' }),
    ],
  },
  {
    label: 'Automation',
    items: [
      page('agents', 'Agents', Bot, 'Find the agents available to your workspace.'),
      page('activity', 'Activity', Activity, 'Review what your workspace automations have done.'),
    ],
  },
  {
    label: 'Settings',
    items: [
      page('integrations', 'Integrations', Plug, 'Manage the tools connected to your workspace.'),
      page('ai-providers', 'AI Providers', Sparkles, 'Configure the providers and models used for AI features.'),
      page('workspace', 'Workspace', Settings2, 'Manage your workspace preferences.', { href: '/dashboard', label: 'Open existing app and settings' }),
    ],
  },
]

export const WORKSPACE_BOTTOM_NAV = WORKSPACE_SECTIONS[0].items

export const WORKSPACE_LEGACY_TOOLS = [
  { href: '/notes', label: 'Editor', icon: FileText, description: 'Create and edit notes.' },
  { href: '/bookmarks', label: 'Bookmarks', icon: Bookmark, description: 'Open your saved links.' },
  { href: '/dashboard', label: 'Legacy workspace', icon: LayoutDashboard, description: 'Open the existing dashboard and settings.' },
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
  const words = query.toLowerCase().trim().split(/\s+/)
  return locations.filter(({ section, page }) => {
    const text = `${section.label} ${page.label} ${page.slug ?? ''}`.toLowerCase()
    return words.every(word => text.includes(word))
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
