import { useState, useEffect } from 'react'
import { useDebounce } from './useDebounce'

export interface MentionSuggestion {
  id: string
  name: string
  role?: string
}

export function useMention(content: string, onInsert: (updated: string) => void, serialized = false) {
  const [results, setSuggestions] = useState<MentionSuggestion[]>([])
  const [selectedIdx, setSelectedIdx] = useState(0)
  const [previousContent, setPreviousContent] = useState(content)
  const [dismissed, setDismissed] = useState(false)
  const atIndex = content.lastIndexOf('@')
  const query = content.slice(atIndex + 1)
  const valid = atIndex !== -1 && !/\s/.test(query) && query.length <= 30
  if (content !== previousContent) {
    setPreviousContent(content)
    setDismissed(false)
    setSelectedIdx(0)
    if (!valid) setSuggestions([])
  }
  const mentionQuery = valid && !dismissed ? query : null
  const suggestions = mentionQuery === null ? [] : results
  const debouncedQ = useDebounce(mentionQuery ?? '', 200)

  // Fetch suggestions
  useEffect(() => {
    if (mentionQuery === null) return
    const controller = new AbortController()
    fetch(`/api/people?q=${encodeURIComponent(debouncedQ)}`, { signal: controller.signal })
      .then(r => r.ok ? r.json() : [])
      .then(d => { if (!controller.signal.aborted) setSuggestions(Array.isArray(d) ? d.slice(0, 6) : []) })
      .catch(() => { if (!controller.signal.aborted) setSuggestions([]) })
    return () => controller.abort()
  }, [debouncedQ, mentionQuery])

  function pickSuggestion(person: MentionSuggestion) {
    const before  = content.slice(0, atIndex)
    const after   = content.slice(atIndex + 1 + (mentionQuery?.length ?? 0))
    const mention = serialized ? `@[${person.name}](person:${person.id})` : `@${person.name}`
    onInsert(`${before}${mention} ${after}`)
    setSuggestions([])
    setDismissed(true)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { setSuggestions([]); setDismissed(true); return }
    if (!suggestions.length) return
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIdx(i => Math.min(i + 1, suggestions.length - 1)) }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setSelectedIdx(i => Math.max(i - 1, 0)) }
    if (e.key === 'Enter') { e.preventDefault(); pickSuggestion(suggestions[selectedIdx]) }
  }

  return { suggestions, selectedIdx, pickSuggestion, handleKeyDown, active: suggestions.length > 0 }
}
