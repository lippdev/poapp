'use client'
import { useState, useEffect } from 'react'
import { Search, FileText, Users, Bookmark, CheckSquare } from 'lucide-react'
import Link from 'next/link'
import { AppLayout } from '@/components/layout/AppLayout'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { PageContainer } from '@/components/layout/PageContainer'

const TYPE_META: Record<string, { icon: React.ElementType; color: string; href: (id: string) => string }> = {
  note: { icon: FileText, color: 'text-[var(--primary)]', href: () => '/notes' },
  person: { icon: Users, color: 'text-emerald-400', href: (id) => `/people/${id}` },
  bookmark: { icon: Bookmark, color: 'text-amber-400', href: () => '/bookmarks' },
  task: { icon: CheckSquare, color: 'text-red-400', href: () => '/tasks' },
}

interface SearchResult {
  id: string
  _type: string
  _label: string
  [key: string]: unknown
}

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounce(query, 300)
  const [search, setSearch] = useState({ query: '', results: [] as SearchResult[], loading: false })
  const { results, loading } = search

  if (search.query !== debouncedQuery) {
    const loading = debouncedQuery.length >= 2
    setSearch({ query: debouncedQuery, results: loading ? results : [], loading })
  }

  useEffect(() => {
    if (debouncedQuery.length < 2) return
    const controller = new AbortController()
    fetch(`/api/search?q=${encodeURIComponent(debouncedQuery)}`, { signal: controller.signal })
      .then(r => r.json())
      .then(data => {
        if (controller.signal.aborted) return
        setSearch(current => current.query === debouncedQuery
          ? { ...current, results: Array.isArray(data) ? data : [], loading: false }
          : current)
      })
      .catch(() => {
        if (controller.signal.aborted) return
        setSearch(current => current.query === debouncedQuery ? { ...current, loading: false } : current)
      })
    return () => controller.abort()
  }, [debouncedQuery])

  return (
    <AppLayout>
      <PageContainer narrow>
        <h1 className="text-xl font-semibold mb-6">Buscar</h1>
        <div className="relative mb-6">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <Input
            className="pl-9 text-base"
            placeholder="Buscar notas, pessoas, favoritos e tarefas…"
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoFocus
          />
        </div>

        {loading && <p className="text-sm text-[var(--muted-foreground)]">Buscando…</p>}

        {!loading && results.length === 0 && debouncedQuery.length >= 2 && (
          <p className="text-sm text-[var(--muted-foreground)]">Nenhum resultado para &quot;{debouncedQuery}&quot;</p>
        )}

        {results.length > 0 && (
          <div className="space-y-1">
            {results.map(result => {
              const meta = TYPE_META[result._type]
              if (!meta) return null
              const Icon = meta.icon
              return (
                <Link
                  key={`${result._type}-${result.id}`}
                  href={meta.href(result.id)}
                  className="flex items-center gap-3 p-3 rounded-lg hover:bg-[var(--accent)] transition-colors"
                >
                  <Icon size={16} className={meta.color} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{result._label}</p>
                    <p className="text-xs text-[var(--muted-foreground)] capitalize">{result._type}</p>
                  </div>
                </Link>
              )
            })}
          </div>
        )}

        {!query && (
          <p className="text-sm text-[var(--muted-foreground)] text-center mt-10">
            Digite para buscar em todos os seus registros
          </p>
        )}
      </PageContainer>
    </AppLayout>
  )
}
