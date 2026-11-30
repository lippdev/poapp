'use client'
import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useRouter, usePathname, useSearchParams } from 'next/navigation'
import { Search, FileText, Users, Bookmark, CheckSquare, Network, LayoutDashboard, ArrowRight } from 'lucide-react'
import { useDebounce } from '@/hooks/useDebounce'
import { searchWorkspacePages, withWorkspaceSelection, WORKSPACE_QUERY_KEY } from '@/lib/synapse/navigation'

interface SearchResult {
  id: string
  _type: string
  _label: string
}

const TYPE_ICON: Record<string, typeof FileText> = {
  note: FileText,
  person: Users,
  bookmark: Bookmark,
  task: CheckSquare,
}

const QUICK_ACTIONS = [
  { label: 'Painel', icon: LayoutDashboard, href: '/dashboard', shortcut: 'G D' },
  { label: 'Notas', icon: FileText, href: '/notes', shortcut: 'G N' },
  { label: 'Pessoas', icon: Users, href: '/people', shortcut: 'G P' },
  { label: 'Favoritos', icon: Bookmark, href: '/bookmarks', shortcut: 'G B' },
  { label: 'Tarefas', icon: CheckSquare, href: '/tasks', shortcut: 'G T' },
  { label: 'Grafo', icon: Network, href: '/graph', shortcut: 'G G' },
]

interface CommandPaletteProps {
  synapse: boolean
  trigger: RefObject<HTMLElement | null>
  onClose: () => void
}

export function CommandPalette({ synapse, trigger, onClose }: CommandPaletteProps) {
  const router = useRouter()
  const pathname = usePathname()
  const workspace = useSearchParams().get(WORKSPACE_QUERY_KEY)
  const [query, setQuery] = useState('')
  const [response, setResponse] = useState<{ query: string; results: SearchResult[] } | null>(null)
  const [selected, setSelected] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const debouncedQuery = useDebounce(query, 200)

  useEffect(() => {
    if (synapse || debouncedQuery.trim().length < 2) return
    const request = new AbortController()
    fetch(`/api/search?q=${encodeURIComponent(debouncedQuery)}`, { signal: request.signal })
      .then(res => res.json())
      .then(data => {
        if (!request.signal.aborted) setResponse({ query: debouncedQuery, results: Array.isArray(data) ? data : [] })
      })
      .catch(() => {
        if (!request.signal.aborted) setResponse({ query: debouncedQuery, results: [] })
      })
    return () => request.abort()
  }, [synapse, debouncedQuery])

  const isContentSearch = !synapse && query.trim().length >= 2
  const loading = isContentSearch && response?.query !== query
  const items = synapse ? searchWorkspacePages(query) : isContentSearch ? (loading ? [] : (response?.results ?? [])) : QUICK_ACTIONS
  const activeIndex = Math.min(selected, items.length - 1)
  const activeId = activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined

  function navigate(href: string) {
    onClose()
    router.push(synapse ? withWorkspaceSelection(href, workspace) : href)
  }

  function handleSelect(index: number) {
    const item = items[index]
    if (!item) return
    if ('href' in item) { navigate(item.href); return }
    if (item._type === 'note') { navigate(`/notes/${item.id}`); return }
    if (item._type === 'person') { navigate(`/people/${item.id}`); return }
    if (item._type === 'bookmark') {
      onClose()
      if (pathname === '/bookmarks') {
        window.dispatchEvent(new CustomEvent('dotstell:bookmark-search', { detail: item._label }))
      } else {
        sessionStorage.setItem('dotstell:bookmark-search', item._label)
        router.push('/bookmarks')
      }
      return
    }
    navigate('/dashboard')
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (items.length) {
        setSelected((activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      handleSelect(activeIndex)
    }
  }

  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose() }}>
      <Dialog.Overlay className="app-command-overlay" />
      <Dialog.Content
        className="app-command"
        aria-describedby={undefined}
        onOpenAutoFocus={event => {
          event.preventDefault()
          inputRef.current?.focus()
        }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          trigger.current?.focus()
        }}
      >
        <Dialog.Title className="sr-only">{synapse ? 'Buscar uma página do espaço de trabalho' : 'Paleta de comandos'}</Dialog.Title>
        <div className="app-command-input-row">
          <Search size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            id="command-palette-search"
            aria-label={synapse ? 'Buscar uma página do espaço de trabalho' : 'Buscar ou ir para'}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            autoComplete="off"
            value={query}
            onChange={event => { setQuery(event.target.value); setSelected(0) }}
            onKeyDown={handleKeyDown}
            placeholder={synapse ? 'Buscar uma página do espaço de trabalho…' : 'Buscar ou ir para…'}
          />
          <Dialog.Close aria-label="Fechar paleta de comandos"><kbd>Esc</kbd></Dialog.Close>
        </div>
        <div className="app-command-results">
          <p role="status">
            {loading ? 'Buscando…' : !items.length ? 'Nenhum resultado' : isContentSearch ? 'Resultados da busca' : 'Navegação rápida'}
          </p>
          <div ref={listRef} id={listId} role="listbox" aria-label={isContentSearch ? 'Resultados da busca' : 'Páginas'}>
            {items.map((item, index) => {
              const isResult = '_type' in item
              const Icon = isResult ? (TYPE_ICON[item._type] ?? FileText) : item.icon
              const isSelected = index === activeIndex
              return (
                <button
                  key={isResult ? `${item._type}-${item.id}` : item.href}
                  id={`${listId}-${index}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  tabIndex={-1}
                  onMouseEnter={() => setSelected(index)}
                  onClick={() => handleSelect(index)}
                >
                  <span className="app-command-icon"><Icon size={15} aria-hidden="true" /></span>
                  <span className="app-command-label">
                    <span>{isResult ? item._label : item.label}</span>
                    {isResult && <small>{item._type}</small>}
                  </span>
                  {'shortcut' in item ? <kbd>{item.shortcut}</kbd> : isSelected && <ArrowRight size={15} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </div>
        <div className="app-command-footer" aria-hidden="true">
          <span><kbd>↑ ↓</kbd> Navegar</span>
          <span><kbd>↵</kbd> Abrir</span>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
