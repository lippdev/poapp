import { describe, expect, it } from 'vitest'
import {
  WORKSPACE_HOME,
  WORKSPACE_SECTIONS,
  getWorkspaceLocation,
  getWorkspacePage,
  searchWorkspacePages,
  workspacePageIsActive,
  WORKSPACE_BOTTOM_NAV,
  withWorkspaceSelection,
} from './navigation'

describe('Synapse navigation', () => {
  it('defines the agreed workspace sections, labels and canonical paths in order', () => {
    expect(WORKSPACE_HOME).toBe('/workspace')
    expect(WORKSPACE_SECTIONS.map(section => [
      section.label,
      section.items.map(page => [page.label, page.href]),
    ])).toEqual([
      ['Workspace', [
        ['Overview', '/workspace'], ['Inbox', '/workspace/inbox'], ['Search', '/workspace/search'],
      ]],
      ['Product Management', [
        ['Products', '/workspace/products'], ['Discovery', '/workspace/discovery'], ['Backlog', '/workspace/backlog'],
        ['Feedbacks', '/workspace/feedbacks'], ['Decisions', '/workspace/decisions'],
      ]],
      ['Knowledge', [
        ['Meetings', '/workspace/meetings'], ['Memory', '/workspace/memory'], ['Knowledge Graph', '/workspace/graph'],
      ]],
      ['Automation', [
        ['Agents', '/workspace/agents'], ['Activity', '/workspace/activity'],
      ]],
      ['Settings', [
        ['Integrations', '/workspace/integrations'], ['AI Providers', '/workspace/ai-providers'], ['Workspace', '/workspace/workspace'],
      ]],
    ])
  })

  it('resolves only registered slugs for the fallback page', () => {
    expect(getWorkspacePage('graph')?.label).toBe('Knowledge Graph')
    expect(getWorkspacePage('workspace')?.label).toBe('Workspace')
    expect(getWorkspacePage('overview')).toBeUndefined()
    expect(getWorkspacePage('products/details')).toBeUndefined()
    expect(getWorkspacePage('missing')).toBeUndefined()
  })

  it('keeps Overview exact and activates subpages on a path segment boundary', () => {
    expect(workspacePageIsActive('/workspace/', WORKSPACE_HOME)).toBe(true)
    expect(workspacePageIsActive('/workspace/products/abc', WORKSPACE_HOME)).toBe(false)
    expect(getWorkspaceLocation('/workspace/products/abc')).toMatchObject({
      section: { label: 'Product Management' },
      page: { label: 'Products' },
    })
    expect(getWorkspaceLocation('/workspace/products-old')).toBeUndefined()
    expect(getWorkspaceLocation('/workspace-other')).toBeUndefined()
    expect(getWorkspaceLocation('/graph')).toBeUndefined()
  })

  it('takes mobile shortcuts and command results from the same registry', () => {
    expect(WORKSPACE_BOTTOM_NAV.map(page => page.label)).toEqual(['Overview', 'Inbox', 'Search'])
    expect(searchWorkspacePages('  KNOWLEDGE   graph ').map(page => page.href)).toEqual(['/workspace/graph'])
    expect(searchWorkspacePages('settings').map(page => page.label)).toEqual(['Integrations', 'AI Providers', 'Workspace'])
    expect(searchWorkspacePages('')).toHaveLength(16)
    expect(searchWorkspacePages('<script>')).toEqual([])
  })

  it('carries only the selected workspace into workspace links', () => {
    expect(withWorkspaceSelection('/workspace', 'team A')).toBe('/workspace?workspace=team+A')
    expect(withWorkspaceSelection('/workspace/products/1?sort=name#details', 'a/b')).toBe('/workspace/products/1?sort=name&workspace=a%2Fb#details')
    expect(withWorkspaceSelection('/workspace?workspace=another', 'current')).toBe('/workspace?workspace=another')
    expect(withWorkspaceSelection('/workspace/graph', null)).toBe('/workspace/graph')
    expect(withWorkspaceSelection('/workspace-other', 'current')).toBe('/workspace-other')
    expect(withWorkspaceSelection('/workspace/%2e%2e/bookmarks', 'current')).toBe('/workspace/%2e%2e/bookmarks')
    expect(withWorkspaceSelection('/bookmarks?sort=name', 'current')).toBe('/bookmarks?sort=name')
    expect(withWorkspaceSelection('https://example.com/workspace', 'current')).toBe('https://example.com/workspace')
  })
})
