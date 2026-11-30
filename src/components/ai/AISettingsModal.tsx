'use client'
import { useState, useEffect, useMemo } from 'react'
import {
  X, Sparkles, ChevronDown, Check, AlertCircle, Loader2,
  Wifi, Database, RefreshCw, MessageSquareText, Search, Wand2,
  HelpCircle, ChevronRight, Plug,
} from 'lucide-react'
import { ConnectAIToolsModal } from './ConnectAIToolsModal'
import {
  AIConfig, AIProvider, EmbeddingProvider,
  PROVIDER_LABELS, EMBEDDING_PROVIDER_LABELS,
  DEFAULT_CHAT_MODELS, DEFAULT_EMBEDDING_MODELS,
  PROVIDERS_WITHOUT_EMBEDDINGS,
} from '@/lib/ai/types'
import { useAISettings } from '@/hooks/useAISettings'
import { useTheme, THEME_DEFS } from '@/hooks/useTheme'
import { triggerBulkEmbedBackground } from '@/lib/ai/autoEmbed'
import { fetchOllamaModelsBrowser, completeOllamaBrowser, checkLocalAgent, LOCAL_AGENT_BASE, isLocalHostname } from '@/lib/ai/ollama-browser'
import { createClient as createSupabaseBrowserClient } from '@/lib/supabase/client'

interface AISettingsModalProps {
  onClose: () => void
}

// What each provider needs from the user
const PROVIDER_NOTES: Record<AIProvider, string> = {
  ollama:    'Gratuito e privado. Funciona no seu computador, sem chave de API.',
  openai:    'Requer conta e chave de API da OpenAI. O uso é cobrado por solicitação.',
  anthropic: 'Requer conta e chave de API da Anthropic. O uso é cobrado por solicitação.',
  gemini:    'Requer chave de API do Google AI Studio. Tem plano gratuito.',
  groq:      'Requer conta na Groq. Oferece respostas rápidas e plano gratuito.',
}

const FALLBACK_OLLAMA_CHAT_MODELS  = ['gemma4:e4b', 'qwen3.5:4b', 'llama3.2', 'phi4-mini', 'qwen2.5:7b', 'gemma2:9b', 'llama3.1', 'mistral']
const FALLBACK_OLLAMA_EMBED_MODELS = ['nomic-embed-text', 'mxbai-embed-large', 'all-minilm']
const CLOUD_PROVIDERS: readonly AIProvider[] = ['openai', 'anthropic', 'groq', 'gemini']

type OllamaModel = { name: string; capabilities: string[] }
type ConnectionResult = { ok: boolean; chatOk: boolean; message: string; embedResult?: { ok: boolean; message: string } }

// First entry in each list is the recommended model for dotstell's use case
const CHAT_MODEL_SUGGESTIONS: Record<AIProvider, string[]> = {
  ollama:    FALLBACK_OLLAMA_CHAT_MODELS,
  openai:    ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo', 'gpt-3.5-turbo'],
  anthropic: ['claude-haiku-4-5-20251001', 'claude-sonnet-5', 'claude-opus-5'],
  gemini:    ['gemini-3.6-flash', 'gemini-2.0-flash', 'gemini-2.0-flash-lite', 'gemini-1.5-flash-002', 'gemini-1.5-flash-8b'],
  groq:      ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile', 'mixtral-8x7b-32768'],
}

// Short guidance shown below the model picker for each provider.
// Kept generic — no specific model names — so it stays accurate as providers release new models.
const MODEL_HINTS: Record<AIProvider, string> = {
  ollama:    'Modelos de até 7 bilhões de parâmetros funcionam bem em todos os recursos. Modelos maiores ficam lentos sem GPU dedicada. O raciocínio antes da resposta é compatível, mas vem desativado para reduzir a espera.',
  openai:    'Recomendamos as variantes Mini ou Turbo: rápidas, de baixo custo e adequadas para resumos e etiquetas.',
  anthropic: 'Haiku é a opção mais rápida e econômica para resumos e etiquetas.',
  gemini:    'Recomendamos Flash ou Lite para resumos e etiquetas: são rápidos e adequados ao plano gratuito.',
  groq:      'Recomendamos modelos Instant ou pequenos, rápidos e compatíveis com o plano gratuito da Groq.',
}

// Models flagged as too heavy for typical use without a GPU
const HEAVY_MODEL_PATTERN = /\b(70b|72b|405b|671b|110b|34b|32b)\b/i

const EMBED_MODEL_SUGGESTIONS: Record<EmbeddingProvider, string[]> = {
  ollama: FALLBACK_OLLAMA_EMBED_MODELS,
  openai: ['text-embedding-3-small', 'text-embedding-3-large'],
  gemini: ['gemini-embedding-001', 'text-embedding-004', 'embedding-001'],
}

// Providers that have NO embedding API — user must choose a separate one
const EMBED_PROVIDER_WHY_NOT: Partial<Record<AIProvider, string>> = {
  anthropic: 'A Anthropic ainda não oferece uma API de vetorização.',
  groq:      'A Groq não oferece uma API de vetorização.',
}

export function AISettingsModal({ onClose }: AISettingsModalProps) {
  const { config, saveConfig, loaded, isConfigured } = useAISettings()
  const { theme } = useTheme()
  const isLight = THEME_DEFS.find(d => d.id === theme)?.dark === false
  const [draft,        setDraft]        = useState<AIConfig>(config)
  const [draftLoaded,  setDraftLoaded]  = useState(loaded)
  const [connectOpen,  setConnectOpen]  = useState(false)

  if (loaded && !draftLoaded) {
    setDraftLoaded(true)
    setDraft(config)
  }
  const { provider, apiKey, model, baseUrl, embeddingProvider, embeddingModel, embeddingApiKey } = draft
  const connection = useMemo(() => ({ provider, apiKey, model, baseUrl, embeddingProvider, embeddingModel, embeddingApiKey }),
    [provider, apiKey, model, baseUrl, embeddingProvider, embeddingModel, embeddingApiKey])
  const [saved,        setSaved]         = useState(false)
  // Build index is only allowed once settings have been saved at least once
  const canBuildIndex = isConfigured || saved
  const [testing,      setTesting]      = useState(false)
  const [completedTest, setCompletedTest] = useState<{ connection: typeof connection; result: ConnectionResult } | null>(null)
  const testResult = completedTest?.connection === connection ? completedTest.result : null
  const [indexing,     setIndexing]     = useState(false)
  const [indexResult,  setIndexResult]  = useState<{ ok: boolean; message: string } | null>(null)
  const [showAdvanced, setShowAdvanced] = useState(false)

  // Live Ollama model list — fetched directly from the browser (Ollama runs on the user's machine)
  const [ollamaRefresh, setOllamaRefresh] = useState(0)
  const ollamaRequest = useMemo(() => ({ provider, embeddingProvider, baseUrl, ollamaRefresh }),
    [provider, embeddingProvider, baseUrl, ollamaRefresh])
  const [ollamaResult, setOllamaResult] = useState<{
    request: typeof ollamaRequest; models: OllamaModel[]; error: string | null
  } | null>(null)
  const ollamaModels = ollamaResult?.models ?? []
  const ollamaFetching = (provider === 'ollama' || embeddingProvider === 'ollama') && ollamaResult?.request !== ollamaRequest
  const ollamaError = ollamaFetching ? null : ollamaResult?.error

  // Local Agent status — only relevant on the live app (not on localhost)
  const [agentRunning,  setAgentRunning]  = useState<boolean | null>(null)
  useEffect(() => {
    const needsAgent = (draft.provider === 'ollama' || draft.embeddingProvider === 'ollama') && !isLocalHostname()
    if (!needsAgent) return
    checkLocalAgent().then(setAgentRunning)
  }, [draft.provider, draft.embeddingProvider])

  useEffect(() => {
    if (ollamaRequest.provider !== 'ollama' && ollamaRequest.embeddingProvider !== 'ollama') return
    const controller = new AbortController()
    async function load() {
      try {
        const resolvedUrl = ollamaRequest.baseUrl || 'http://localhost:11434'
        let models: OllamaModel[]
        if (isLocalHostname()) {
          // Route through the localhost dev server when a proxy blocks direct access to Ollama.
          const params = new URLSearchParams({ baseUrl: resolvedUrl })
          const res    = await fetch(`/api/ai/ollama-models?${params}`, { signal: controller.signal })
          const data   = await res.json()
          if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
          models = data.models ?? []
        } else {
          models = await fetchOllamaModelsBrowser(resolvedUrl)
        }
        if (controller.signal.aborted) return
        setOllamaResult({ request: ollamaRequest, models, error: null })
        // Auto-select the best available chat model if the current one isn't installed
        setDraft(prev => {
          if (prev.provider !== 'ollama' || prev.baseUrl !== ollamaRequest.baseUrl) return prev
          const names = models.map(m => m.name)
          if (names.length > 0 && !names.includes(prev.model)) {
            const best = models.find(m => m.capabilities.includes('completion'))?.name ?? names[0]
            return { ...prev, model: best }
          }
          return prev
        })
      } catch (err) {
        if (!controller.signal.aborted) {
          setOllamaResult({ request: ollamaRequest, models: [], error: err instanceof Error ? err.message : 'Não foi possível acessar o Ollama' })
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [ollamaRequest])

  // Live model list for cloud providers (OpenAI, Anthropic, Groq, Gemini)
  const [cloudRefresh, setCloudRefresh] = useState(0)
  const cloudRequest = useMemo(() => ({ provider, apiKey, embeddingProvider, embeddingApiKey, cloudRefresh }),
    [provider, apiKey, embeddingProvider, embeddingApiKey, cloudRefresh])
  const [cloudResult, setCloudResult] = useState<{ request: typeof cloudRequest; models: string[] } | null>(null)
  const [cloudEmbedModels, setCloudEmbedModels] = useState<string[]>([])
  const cloudEnabled = CLOUD_PROVIDERS.includes(provider) && Boolean(apiKey)
  if (!cloudEnabled && cloudResult) setCloudResult(null)
  const cloudModels = cloudEnabled ? cloudResult?.models ?? [] : []
  const cloudFetching = cloudEnabled && cloudResult?.request !== cloudRequest

  useEffect(() => {
    const provider = cloudEnabled ? cloudRequest.provider : 'gemini'
    const apiKey = cloudEnabled ? cloudRequest.apiKey
      : cloudRequest.embeddingProvider === 'gemini' ? cloudRequest.embeddingApiKey : undefined
    if (!apiKey) return
    const controller = new AbortController()
    async function load() {
      try {
        const endpoint = provider === 'gemini' ? '/api/ai/gemini-models' : '/api/ai/cloud-models'
        const payload = provider === 'gemini' ? { apiKey } : { provider, apiKey }
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
        if (controller.signal.aborted) return
        const models: string[] = data.models ?? []
        const embedModels: string[] = data.embedModels ?? []
        if (cloudEnabled) setCloudResult({ request: cloudRequest, models })
        setCloudEmbedModels(embedModels)
        setDraft(prev => {
          if (prev.provider !== cloudRequest.provider || prev.apiKey !== cloudRequest.apiKey ||
              prev.embeddingProvider !== cloudRequest.embeddingProvider || prev.embeddingApiKey !== cloudRequest.embeddingApiKey) return prev
          let next = prev
          if (cloudEnabled && models.length > 0 && !models.includes(prev.model)) {
            next = { ...next, model: models[0] }
          }
          if (provider === 'gemini' && prev.embeddingProvider === 'gemini' && embedModels.length > 0 && !embedModels.includes(prev.embeddingModel)) {
            next = { ...next, embeddingModel: embedModels[0] }
          }
          return next
        })
      } catch {
        if (cloudEnabled && !controller.signal.aborted) {
          setCloudResult({ request: cloudRequest, models: [] })
          setCloudEmbedModels([])
        }
      }
    }
    void load()
    return () => controller.abort()
  }, [cloudEnabled, cloudRequest])

  // Ollama returns model names with `:latest` tag (e.g. "nomic-embed-text:latest")
  // but users typically save them without the tag. Normalise for comparison.
  const normalizeModel = (m: string) => m.replace(/:latest$/, '')

  const needsSeparateEmbedProvider = PROVIDERS_WITHOUT_EMBEDDINGS.includes(draft.provider)
  const ollamaNames = ollamaModels.map(m => m.name)
  // When live models are available, trust that list exclusively — never blend in the static
  // fallback, which contains potentially deprecated model names. Static list is fallback only.
  const chatModels  = draft.provider === 'ollama' && ollamaNames.length > 0
    ? ollamaNames
    : cloudModels.length > 0
    ? cloudModels
    : CHAT_MODEL_SUGGESTIONS[draft.provider]
  const embedModels = draft.embeddingProvider === 'ollama' && ollamaNames.length > 0
    ? ollamaNames
    : draft.embeddingProvider === 'gemini' && cloudEmbedModels.length > 0
    ? cloudEmbedModels
    : EMBED_MODEL_SUGGESTIONS[draft.embeddingProvider]

  async function testChatConnection(): Promise<{ ok: boolean; message: string }> {
    if (draft.provider === 'ollama' && !isLocalHostname()) {
      const running = await checkLocalAgent()
      setAgentRunning(running)
      await completeOllamaBrowser(draft, [{ role: 'user', content: 'Reply with exactly: OK' }])
      return { ok: true, message: running ? 'Conversa (Ollama pelo agente): disponível' : 'Conversa (Ollama): disponível' }
    }
    const res = await fetch('/api/ai/chat', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({ config: draft, messages: [{ role: 'user', content: 'Reply with exactly: OK' }] }),
    })
    if (!res.ok) {
      let errMsg = `Falha de conexão (HTTP ${res.status})`
      try {
        const body = await res.json()
        if (body.error) errMsg = body.error
      } catch { /* non-JSON error body — fall through to HTTP status message */ }
      throw new Error(errMsg)
    }
    const reader  = res.body!.getReader()
    const decoder = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      for (const line of decoder.decode(value).split('\n')) {
        if (!line.startsWith('data: ')) continue
        try { const c = JSON.parse(line.slice(6)); if (c.done) break } catch {}
      }
    }
    return { ok: true, message: `Conversa (${PROVIDER_LABELS[draft.provider]}): disponível` }
  }

  async function testEmbedConnection(): Promise<{ ok: boolean; message: string }> {
    const ep = draft.embeddingProvider
    if (ep === 'gemini') {
      const apiKey = draft.embeddingApiKey ?? (draft.provider === 'gemini' ? draft.apiKey : '') ?? ''
      if (!apiKey) return { ok: false, message: 'Vetorização (Gemini): adicione a chave de API na seção de busca.' }
      const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta'
      const res = await fetch(`${GEMINI_BASE}/models/${draft.embeddingModel}:embedContent`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body:    JSON.stringify({ model: `models/${draft.embeddingModel}`, content: { parts: [{ text: 'test' }] }, outputDimensionality: 768 }),
        signal:  AbortSignal.timeout(8000),
      })
      if (!res.ok) {
        const raw = await res.text().catch(() => res.statusText)
        const msg = (() => { try { return JSON.parse(raw)?.error?.message ?? raw } catch { return raw } })()
        return { ok: false, message: `Vetorização (Gemini): ${res.status === 404 ? `o modelo “${draft.embeddingModel}” não foi encontrado. Confira o nome.` : msg}` }
      }
      return { ok: true, message: `Vetorização (${draft.embeddingModel}): disponível` }
    }
    if (ep === 'ollama' && !isLocalHostname()) {
      const running = await checkLocalAgent()
      if (!running) return { ok: false, message: 'Vetorização (Ollama): inicie o agente local na porta 12345.' }
      const res = await fetch(`${LOCAL_AGENT_BASE}/api/embeddings`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ model: draft.embeddingModel, prompt: 'test' }),
        signal:  AbortSignal.timeout(12000),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
        return { ok: false, message: `Vetorização (Ollama): ${err.error ?? 'falha'}` }
      }
      return { ok: true, message: `Vetorização (${draft.embeddingModel} pelo agente): disponível` }
    }
    // Same provider as chat, or Ollama on localhost — covered by the chat test
    return { ok: true, message: `Vetorização (${draft.embeddingModel}): disponível` }
  }

  async function testConnection() {
    setTesting(true)
    setCompletedTest(null)
    try {
      const chatResult = await testChatConnection()
      // Only test embedding separately when it's a different provider from chat
      const testEmbed = draft.embeddingProvider !== draft.provider ||
        (draft.embeddingProvider === 'gemini' && !!draft.embeddingApiKey)
      const embedResult = testEmbed ? await testEmbedConnection().catch(e => ({
        ok: false, message: e instanceof Error ? e.message : 'Falha no teste de vetorização',
      })) : undefined
      const allOk = chatResult.ok && (!embedResult || embedResult.ok)
      setCompletedTest({ connection, result: { ok: allOk, chatOk: chatResult.ok, message: chatResult.message, embedResult } })
    } catch (err) {
      setCompletedTest({ connection, result: { ok: false, chatOk: false, message: err instanceof Error ? err.message : 'Falha na conexão' } })
    } finally {
      setTesting(false)
    }
  }

  async function buildSearchIndex() {
    // When embeddingProvider is Ollama on the live app, use a browser-side pipeline
    // (the server-side route runs on Vercel and cannot reach the user's local Ollama)
    if (draft.embeddingProvider === 'ollama' && !isLocalHostname()) {
      await buildSearchIndexBrowserOllama()
      return
    }
    setIndexing(true)
    setIndexResult(null)
    try {
      const res  = await fetch('/api/ai/embed', {
        method:  'PUT',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ config: draft }),
      })
      const data = await res.json()
      if (!res.ok) { setIndexResult({ ok: false, message: data.error ?? 'Não foi possível criar o índice' }); return }
      const already  = (data.grandTotal ?? data.total ?? 0) - (data.total ?? 0)
      const alreadyMsg = already > 0 ? `, ${already} já em dia` : ''
      const msg = data.total === 0
        ? `O índice já está atualizado (${data.grandTotal ?? 0} itens).`
        : `Itens indexados: ${data.succeeded} de ${data.grandTotal ?? data.total}${alreadyMsg}${data.failed > 0 ? ` (${data.failed} com falha${data.firstError ? `: ${data.firstError}` : ''})` : ''}`
      setIndexResult({ ok: true, message: msg })
    } catch (err) {
      setIndexResult({ ok: false, message: err instanceof Error ? err.message : 'Não foi possível criar o índice' })
    } finally {
      setIndexing(false)
    }
  }

  async function buildSearchIndexBrowserOllama() {
    setIndexing(true)
    setIndexResult(null)
    const agentRunning = await checkLocalAgent()
    if (!agentRunning) {
      setIndexResult({ ok: false, message: 'O agente local não está em execução na porta 12345. Inicie com: node packages/agent/index.mjs' })
      setIndexing(false)
      return
    }
    try {
      const supabase = createSupabaseBrowserClient()
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Você precisa entrar na conta')
      // Fetch notes, bookmarks, and tasks without embeddings (limit 100 each) + total counts
      const [
        { data: notes, error: ne }, { data: bookmarks, error: be }, { data: tasks, error: te },
        { count: totalNotes }, { count: totalBookmarks }, { count: totalTasks },
      ] = await Promise.all([
        supabase.from('notes').select('id, title, content').eq('user_id', user.id).is('embedding', null).is('deleted_at', null).limit(100),
        supabase.from('bookmarks').select('id, title, description').eq('user_id', user.id).is('embedding', null).limit(100),
        supabase.from('tasks').select('id, title, description, status, priority, due_date, tags').eq('user_id', user.id).is('embedding', null).limit(100),
        supabase.from('notes').select('*', { count: 'exact', head: true }).eq('user_id', user.id).is('deleted_at', null),
        supabase.from('bookmarks').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
        supabase.from('tasks').select('*', { count: 'exact', head: true }).eq('user_id', user.id),
      ])
      if (ne || be || te) throw new Error(`Não foi possível carregar os itens: ${ne?.message ?? be?.message ?? te?.message}`)
      const grandTotal = (totalNotes ?? 0) + (totalBookmarks ?? 0) + (totalTasks ?? 0)

      const items: Array<{ table: 'notes' | 'bookmarks' | 'tasks'; id: string; text: string }> = [
        ...(notes ?? []).map(n => ({
          table: 'notes' as const,
          id:    n.id,
          text:  `${n.title}\n${n.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`.slice(0, 8000),
        })),
        ...(bookmarks ?? []).map(b => ({
          table: 'bookmarks' as const,
          id:    b.id,
          text:  `${b.title}\n${b.description ?? ''}`.slice(0, 8000),
        })),
        ...(tasks ?? []).map(t => {
          const meta = [`Status: ${t.status}`, `Priority: ${t.priority}`]
          if (t.due_date) meta.push(`Due: ${t.due_date.split('T')[0]}`)
          if (t.tags?.length) meta.push(t.tags.join(', '))
          const parts = [t.title]
          if (t.description?.trim()) parts.push(t.description.trim())
          parts.push(meta.join(' · '))
          return { table: 'tasks' as const, id: t.id, text: parts.join('\n').slice(0, 8000) }
        }),
      ]

      const total = items.length
      let succeeded = 0, failed = 0, firstError = ''

      for (const item of items) {
        try {
          const res = await fetch(`${LOCAL_AGENT_BASE}/api/embeddings`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ model: draft.embeddingModel, prompt: item.text }),
          })
          if (!res.ok) {
            const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }))
            throw new Error(err.error ?? `Ollama returned ${res.status}`)
          }
          const data      = await res.json()
          const embedding = data.embedding as number[]
          if (!Array.isArray(embedding) || embedding.length === 0) throw new Error('O Ollama retornou um vetor vazio')
          if (embedding.length !== 768) throw new Error(`O modelo retorna vetores de ${embedding.length} dimensões, mas o banco exige 768. Escolha nomic-embed-text ou outro modelo com 768 dimensões.`)
          const { error: dbError } = await supabase.from(item.table)
            .update({ embedding, embedding_model: draft.embeddingModel })
            .eq('id', item.id)
            .eq('user_id', user.id)
          if (dbError) throw new Error(`Não foi possível atualizar o banco: ${dbError.message}`)
          succeeded++
        } catch (e) {
          failed++
          if (!firstError) firstError = e instanceof Error ? e.message : String(e)
        }
      }

      const already    = grandTotal - total
      const alreadyMsg = already > 0 ? `, ${already} já em dia` : ''
      const msg = total === 0
        ? `O índice já está atualizado (${grandTotal} itens).`
        : `Itens indexados: ${succeeded} de ${grandTotal}${alreadyMsg}${failed > 0 ? ` (${failed} com falha${firstError ? `: ${firstError}` : ''})` : ''}`
      setIndexResult({ ok: true, message: msg })
    } catch (err) {
      setIndexResult({ ok: false, message: err instanceof Error ? err.message : 'Não foi possível criar o índice' })
    } finally {
      setIndexing(false)
    }
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: '24px 24px 20px', width: '100%', maxWidth: 520, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.6)' }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--primary) 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Sparkles size={16} color="var(--primary)" />
            </div>
            <div>
              <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Configurações de IA</p>
              <p style={{ margin: 0, fontSize: 11, color: 'var(--muted-foreground)' }}>As chaves de API ficam salvas apenas neste navegador</p>
            </div>
          </div>
          <button type="button" onClick={onClose} style={iconBtn}><X size={15} /></button>
        </div>

        {/* ── What AI does in dotstell ── */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6, marginBottom: 20 }}>
          {[
            { icon: <MessageSquareText size={13} color="var(--primary)" />, label: 'Conversar',    desc: 'Faça perguntas sobre suas notas, tarefas e favoritos' },
            { icon: <Wand2            size={13} color="var(--primary)" />, label: 'Assistente',  desc: 'Rewrite, expand, fix, outline text' },
            { icon: <Search           size={13} color="var(--primary)" />, label: 'Buscar',  desc: 'Encontre notas pelo significado, não só pelas palavras-chave' },
          ].map(f => (
            <div key={f.label} style={{ padding: '8px 10px', borderRadius: 8, backgroundColor: 'var(--muted)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                {f.icon}
                <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--foreground)' }}>{f.label}</span>
              </div>
              <span style={{ fontSize: 10, color: 'var(--muted-foreground)', lineHeight: 1.4 }}>{f.desc}</span>
            </div>
          ))}
        </div>

        {/* ── Step 1: AI Model ── */}
        <SectionHeader step={1} title="Escolher modelo de IA" subtitle="Usado na conversa, na assistência e na geração de texto" />

        <Field label="Provedor">
          <Select
            value={draft.provider}
            options={(Object.keys(PROVIDER_LABELS) as AIProvider[]).map(p => ({ value: p, label: PROVIDER_LABELS[p] }))}
            onChange={v => setDraft(prev => ({
              ...prev,
              provider:          v as AIProvider,
              model:             DEFAULT_CHAT_MODELS[v as AIProvider],
              // Clear Ollama-specific baseUrl when switching to a cloud provider so
              // openaiStream doesn't accidentally hit localhost:11434
              baseUrl:           (v as AIProvider) === 'ollama' ? prev.baseUrl : undefined,
              embeddingProvider: PROVIDERS_WITHOUT_EMBEDDINGS.includes(v as AIProvider) ? prev.embeddingProvider : v as EmbeddingProvider,
              embeddingModel:    PROVIDERS_WITHOUT_EMBEDDINGS.includes(v as AIProvider) ? prev.embeddingModel : DEFAULT_EMBEDDING_MODELS[v as EmbeddingProvider] ?? prev.embeddingModel,
            }))}
          />
          <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted-foreground)' }}>{PROVIDER_NOTES[draft.provider]}</p>
        </Field>

        {draft.provider === 'ollama' ? (
          <Field label="URL do Ollama">
            <input
              value={draft.baseUrl ?? 'http://localhost:11434'}
              onChange={e => setDraft(p => ({ ...p, baseUrl: e.target.value }))}
              style={inputStyle}
            />
          </Field>
        ) : (
          <Field label="Chave de API">
            <input
              type="password"
              value={draft.apiKey ?? ''}
              onChange={e => setDraft(p => ({ ...p, apiKey: e.target.value }))}
              placeholder="Cole sua chave de API aqui"
              style={inputStyle}
            />
          </Field>
        )}

        <Field
          label="Modelo"
          aside={draft.provider === 'ollama' ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10 }}>
              {ollamaFetching
                ? <><Loader2 size={10} style={{ animation: 'spin 1s linear infinite' }} color="var(--muted-foreground)" /> detectando…</>
                : ollamaError
                ? <span style={{ color: isLight ? '#b91c1c' : '#f87171' }}>
                    {ollamaError.includes('CORS') ? 'CORS não configurado. Veja abaixo.'
                      : ollamaError.includes('Private Network') ? 'O navegador bloqueia o Ollama. Veja abaixo.'
                      : 'Ollama não encontrado. O serviço está em execução?'}
                  </span>
                : <span style={{ color: isLight ? '#15803d' : '#4ade80' }}>{ollamaModels.length} {ollamaModels.length === 1 ? 'modelo instalado' : 'modelos instalados'}</span>
              }
              <button type="button" onClick={() => setOllamaRefresh(n => n + 1)} title="Atualizar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', padding: 1, display: 'flex' }}>
                <RefreshCw size={9} />
              </button>
            </span>
          ) : draft.apiKey ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, color: 'var(--muted-foreground)' }}>
              {cloudFetching
                ? <><Loader2 size={10} style={{ animation: 'spin 1s linear infinite' }} /> buscando modelos…</>
                : cloudModels.length > 0
                ? <span style={{ color: isLight ? '#15803d' : '#4ade80' }}>{cloudModels.length} modelos disponíveis</span>
                : null
              }
              <button type="button" onClick={() => setCloudRefresh(n => n + 1)} title="Atualizar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', padding: 1, display: 'flex' }}>
                <RefreshCw size={9} />
              </button>
            </span>
          ) : undefined}
        >
          <ModelInput
            value={draft.model}
            suggestions={chatModels}
            recommendedModel={CHAT_MODEL_SUGGESTIONS[draft.provider][0]}
            onChange={v => setDraft(p => ({ ...p, model: v }))}
          />
          {/* Per-provider model guidance */}
          <p style={{ margin: '5px 0 0', fontSize: 11, color: 'var(--muted-foreground)', lineHeight: 1.5 }}>
            💡 {MODEL_HINTS[draft.provider]}
          </p>
          {/* Thinking switch — Ollama only; off by default because it makes replies slower and can leave small models without an answer */}
          {draft.provider === 'ollama' && (
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, marginTop: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={draft.ollamaThinking === true}
                onChange={e => setDraft(p => ({ ...p, ollamaThinking: e.target.checked }))}
                style={{ marginTop: 2 }}
              />
              <span style={{ fontSize: 12, color: 'var(--foreground)', lineHeight: 1.5 }}>
                Permitir que o modelo raciocine antes de responder
                <span style={{ display: 'block', fontSize: 11, color: 'var(--muted-foreground)' }}>
                  Deixe desativado para a maioria dos usos. Modelos como Qwen 3.5 e Gemma 4 podem raciocinar antes de responder, o que ajuda em perguntas difíceis, mas aumenta o tempo de resposta (de 2 a 8 vezes nos testes) e o consumo de memória. O ganho é pequeno para notas de reunião, títulos e etiquetas. Modelos sem raciocínio não são afetados.
                </span>
              </span>
            </label>
          )}
          {/* Heavy model warning — shown when user picks a known large model */}
          {HEAVY_MODEL_PATTERN.test(draft.model) && (
            <div style={{ marginTop: 6, padding: '6px 10px', borderRadius: 7, backgroundColor: isLight ? 'rgba(180,83,9,0.08)' : 'rgba(251,191,36,0.08)', border: `1px solid ${isLight ? 'rgba(180,83,9,0.3)' : 'rgba(251,191,36,0.25)'}`, fontSize: 11, color: isLight ? '#92400e' : '#fbbf24', display: 'flex', gap: 6, alignItems: 'flex-start' }}>
              <AlertCircle size={11} style={{ flexShrink: 0, marginTop: 1 }} />
              Modelo grande detectado. Sem uma GPU dedicada potente, ele pode ficar lento. Considere usar um modelo de 7 bilhões de parâmetros.
            </div>
          )}
          {/* CORS notice — shown when Ollama is running but browser access isn't enabled */}
          {draft.provider === 'ollama' && ollamaError?.includes('CORS') && (
            <Notice type="warning" style={{ marginTop: 6 }}>
              {ollamaError}
            </Notice>
          )}
          {/* Local Agent status — only shown on the live app when Ollama is selected */}
          {draft.provider === 'ollama' && !isLocalHostname() && agentRunning === false && (
            <Notice type="warning" style={{ marginTop: 6 }} href="http://127.0.0.1:12345/health" hrefLabel="Check agent health">
              O agente local do Dotstell não foi encontrado na porta 12345. O navegador impede a conexão direta de dotstell.app com o Ollama (Private Network Access). Inicie o agente:{' '}
              <code style={{ fontSize: 10, backgroundColor: 'rgba(0,0,0,0.2)', padding: '1px 4px', borderRadius: 3 }}>
                node packages/agent/index.mjs
              </code>
            </Notice>
          )}
          {draft.provider === 'ollama' && !isLocalHostname() && agentRunning === true && (
            <Notice type="success" style={{ marginTop: 6 }}>
              O agente local do Dotstell está em execução e encaminha as conexões com o Ollama.
            </Notice>
          )}
        </Field>

        {/* ── Step 2: Semantic Search ── */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 4 }}>
          <SectionHeader step={2} title="Ativar busca semântica" subtitle="Usada nas notas relacionadas, no contexto da conversa com IA e na busca por significado" />

          {needsSeparateEmbedProvider && (
            <Notice type="warning">
              {EMBED_PROVIDER_WHY_NOT[draft.provider]} Escolha um provedor para ativar a busca semântica. Ele só é necessário para criar o índice, então uma conta gratuita é suficiente.
            </Notice>
          )}

          <Field label="Provedor de busca">
            <Select
              value={draft.embeddingProvider}
              options={(Object.keys(EMBEDDING_PROVIDER_LABELS) as EmbeddingProvider[]).map(p => ({ value: p, label: EMBEDDING_PROVIDER_LABELS[p] }))}
              onChange={v => setDraft(p => ({ ...p, embeddingProvider: v as EmbeddingProvider, embeddingModel: DEFAULT_EMBEDDING_MODELS[v as EmbeddingProvider] }))}
            />
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted-foreground)' }}>
              Só Ollama, OpenAI e Google Gemini oferecem APIs de vetorização. Anthropic e Groq ainda não oferecem esse recurso.
            </p>
          </Field>

          {draft.embeddingProvider !== 'ollama' && draft.embeddingProvider !== draft.provider && (
            <Field label="Chave de API da busca">
              <input
                type="password"
                value={draft.embeddingApiKey ?? ''}
                onChange={e => setDraft(p => ({ ...p, embeddingApiKey: e.target.value }))}
                placeholder={`Chave de API de ${PROVIDER_LABELS[draft.embeddingProvider as AIProvider] ?? draft.embeddingProvider}`}
                style={inputStyle}
              />
              <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--muted-foreground)' }}>
                Esta chave é diferente da usada no chat. Cole aqui a chave do {PROVIDER_LABELS[draft.embeddingProvider as AIProvider] ?? draft.embeddingProvider} .
              </p>
            </Field>
          )}

          <Field label="Modelo de vetorização">
            {draft.embeddingProvider === 'ollama' && ollamaNames.length > 0 && !ollamaNames.some(m => normalizeModel(m) === normalizeModel(draft.embeddingModel)) && (
              <Notice type="warning" style={{ marginBottom: 6 }}>
                <strong>{draft.embeddingModel}</strong> não está instalado. Execute <code style={{ fontSize: 10, backgroundColor: 'rgba(0,0,0,0.2)', padding: '1px 4px', borderRadius: 3 }}>ollama pull nomic-embed-text</code> ou escolha um modelo já instalado.
              </Notice>
            )}
            {draft.embeddingProvider === 'ollama' && !isLocalHostname() && (
              <Notice
                type={agentRunning === true ? 'success' : 'warning'}
                style={{ marginBottom: 6 }}
                {...(agentRunning !== true ? { href: 'http://127.0.0.1:12345/health', hrefLabel: 'Verificar o agente' } : {})}
              >
                {agentRunning === true
                  ? 'A vetorização local com Ollama está ativa. O navegador cria o índice por meio do agente local.'
                  : <>
                      A vetorização com Ollama precisa do agente local na porta 12345. Inicie-o antes de criar o índice de busca:{' '}
                      <code style={{ fontSize: 10, backgroundColor: 'rgba(0,0,0,0.2)', padding: '1px 4px', borderRadius: 3 }}>
                        node packages/agent/index.mjs
                      </code>
                    </>
                }
              </Notice>
            )}
            <ModelInput value={draft.embeddingModel} suggestions={embedModels} onChange={v => setDraft(p => ({ ...p, embeddingModel: v }))} />
          </Field>
        </div>

        {/* ── Step 3: Build search index ── */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 4 }}>
          <SectionHeader step={3} title="Criar índice de busca" subtitle="Faça uma vez para buscar notas, favoritos e tarefas pelo significado" />
          {!canBuildIndex ? (
            <Notice type="warning" style={{ marginBottom: 10 }}>
              Salve as configurações de IA (etapas 1 e 2) e volte aqui para criar o índice de busca.
            </Notice>
          ) : (
            <p style={{ fontSize: 12, color: 'var(--muted-foreground)', margin: '0 0 10px', lineHeight: 1.5 }}>
              O Synapse cria uma representação numérica (vetor) de cada nota, favorito e tarefa para que a IA encontre conteúdo pelo significado. A operação roda uma vez; os novos itens são indexados automaticamente.
            </p>
          )}
          <button
            type="button"
            onClick={buildSearchIndex}
            disabled={indexing || !canBuildIndex}
            title={!canBuildIndex ? 'Salve as configurações para poder criar o índice' : undefined}
            style={{
              width: '100%', padding: '9px', borderRadius: 8,
              border: '1px solid var(--border)',
              backgroundColor: 'var(--muted)',
              color: canBuildIndex ? 'var(--foreground)' : 'var(--muted-foreground)',
              fontSize: 12,
              cursor: indexing || !canBuildIndex ? 'default' : 'pointer',
              fontWeight: 600,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              opacity: canBuildIndex ? 1 : 0.45,
            }}
          >
            {indexing
              ? <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Criando o índice do seu conteúdo…</>
              : <><Database size={13} /> Criar índice de busca</>
            }
          </button>
          {indexResult && (
            <Notice type={indexResult.ok ? 'success' : 'error'} style={{ marginTop: 8 }}>
              {indexResult.message}
            </Notice>
          )}
        </div>

        {/* ── Advanced (collapsible) ── */}
        {draft.provider === 'ollama' && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
            <button type="button" onClick={() => setShowAdvanced(v => !v)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, padding: 0, width: '100%' }}>
              <ChevronRight size={11} style={{ transform: showAdvanced ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }} />
              Avançado — URL separada do Ollama para vetorização
            </button>
            {showAdvanced && (
              <Field label="URL do Ollama para vetorização" style={{ marginTop: 8 }}>
                <input
                  value={draft.embeddingBaseUrl ?? draft.baseUrl ?? 'http://localhost:11434'}
                  onChange={e => setDraft(p => ({ ...p, embeddingBaseUrl: e.target.value }))}
                  placeholder="http://localhost:11434"
                  style={inputStyle}
                />
              </Field>
            )}
          </div>
        )}

        {/* ── Test connection ── */}
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16, marginTop: 4 }}>
          <button
            type="button"
            onClick={testConnection}
            disabled={testing}
            style={{ width: '100%', padding: '9px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'transparent', color: 'var(--foreground)', fontSize: 12, cursor: testing ? 'default' : 'pointer', fontWeight: 500, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            {testing ? <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Testando…</> : <><Wifi size={13} /> Testar conexão</>}
          </button>
          {testResult && (
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Notice type={testResult.chatOk ? 'success' : 'error'}>
                {testResult.message}
              </Notice>
              {testResult.embedResult && (
                <Notice type={testResult.embedResult.ok ? 'success' : 'error'}>
                  {testResult.embedResult.message}
                </Notice>
              )}
            </div>
          )}
        </div>

        {/* ── Connect AI tools (MCP server) ── independent of the provider chosen above */}
        <button
          type="button"
          onClick={() => setConnectOpen(true)}
          style={{ width: '100%', marginTop: 16, padding: '10px 12px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--muted)', color: 'var(--foreground)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}
        >
          <Plug size={15} color="var(--primary)" style={{ flexShrink: 0 }} />
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontSize: 12, fontWeight: 700 }}>Conectar ferramentas de IA (servidor MCP)</span>
            <span style={{ display: 'block', fontSize: 11, color: 'var(--muted-foreground)' }}>Permita que Codex, Claude Code, Cursor e outras ferramentas leiam suas notas. O acesso é somente leitura.</span>
          </span>
          <ChevronRight size={14} color="var(--muted-foreground)" />
        </button>

        {/* ── Save / Cancel ── */}
        <div style={{ display: 'flex', gap: 8, paddingTop: 16 }}>
          <button type="button" onClick={onClose} style={{ flex: 1, padding: '9px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'transparent', color: 'var(--foreground)', fontSize: 13, cursor: 'pointer', fontWeight: 500 }}>
            Cancelar
          </button>
          <button
            type="button"
            disabled={saved}
            onClick={() => {
              const prevEmbeddingProvider = config.embeddingProvider
              saveConfig(draft)
              // If the embedding provider changed, silently re-index all un-embedded items
              // so items created under the old provider are picked up automatically.
              if (draft.embeddingProvider !== prevEmbeddingProvider) {
                triggerBulkEmbedBackground(draft)
              }
              setSaved(true)
              setTimeout(onClose, 900)
            }}
            style={{ flex: 2, padding: '9px', borderRadius: 8, border: 'none', backgroundColor: saved ? '#22c55e' : 'var(--primary)', color: 'white', fontSize: 13, cursor: saved ? 'default' : 'pointer', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'background-color 0.2s' }}
          >
            {saved ? <><Check size={14} /> Salvo!</> : 'Salvar configurações'}
          </button>
        </div>
      </div>
      {connectOpen && <ConnectAIToolsModal onClose={() => setConnectOpen(false)} />}
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────
function SectionHeader({ step, title, subtitle }: { step: number; title: string; subtitle: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 12 }}>
      <div style={{ width: 20, height: 20, borderRadius: '50%', backgroundColor: 'var(--primary)', color: 'white', fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 }}>
        {step}
      </div>
      <div>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--foreground)' }}>{title}</p>
        <p style={{ margin: 0, fontSize: 11, color: 'var(--muted-foreground)' }}>{subtitle}</p>
      </div>
    </div>
  )
}

function Field({ label, children, aside, style }: { label: string; children: React.ReactNode; aside?: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ marginBottom: 10, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
        <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: 'var(--foreground)' }}>{label}</p>
        {aside}
      </div>
      {children}
    </div>
  )
}

function Notice({ type, children, style, href, hrefLabel }: {
  type: 'success' | 'error' | 'warning'
  children: React.ReactNode
  style?: React.CSSProperties
  href?: string
  hrefLabel?: string
}) {
  const { theme } = useTheme()
  const light = THEME_DEFS.find(d => d.id === theme)?.dark === false
  const colors = light ? {
    success: { bg: 'rgba(22,163,74,0.10)',    border: 'rgba(22,101,52,0.35)',   text: '#166534' },
    error:   { bg: 'rgba(220,38,38,0.10)',    border: 'rgba(185,28,28,0.35)',   text: '#991b1b' },
    warning: { bg: 'rgba(180,83,9,0.10)',     border: 'rgba(180,83,9,0.35)',    text: '#92400e' },
  } : {
    success: { bg: 'rgba(74,222,128,0.08)',   border: 'rgba(74,222,128,0.3)',   text: '#4ade80' },
    error:   { bg: 'rgba(248,113,113,0.08)',  border: 'rgba(248,113,113,0.3)',  text: '#f87171' },
    warning: { bg: 'rgba(251,191,36,0.08)',   border: 'rgba(251,191,36,0.3)',   text: '#fbbf24' },
  }
  const c    = colors[type]
  const Icon = type === 'success' ? Check : AlertCircle

  // Parse "message|||url|||link label" format emitted by providerError()
  // Explicit href/hrefLabel props take precedence over the encoded string format.
  let message:   React.ReactNode = children
  let helpUrl:   string | null   = href ?? null
  let helpLabel: string | null   = hrefLabel ?? null
  if (!href && typeof children === 'string' && children.includes('|||')) {
    const parts = children.split('|||')
    message   = parts[0]
    helpUrl   = parts[1] ?? null
    // Strip trailing ↗ from legacy encoded labels — the link renders it itself
    helpLabel = (parts[2] ?? null)?.replace(/\s*↗\s*$/, '') ?? null
  }

  return (
    <div style={{ padding: '8px 10px', borderRadius: 8, fontSize: 11, lineHeight: 1.5, display: 'flex', alignItems: 'flex-start', gap: 6, backgroundColor: c.bg, border: `1px solid ${c.border}`, color: c.text, ...style }}>
      <Icon size={12} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>
        {message}
        {helpUrl && helpLabel && (
          <a href={helpUrl} target="_blank" rel="noopener noreferrer"
            style={{ display: 'block', marginTop: 4, fontSize: 10, fontWeight: 600, color: c.text, textDecoration: 'underline', opacity: 0.9 }}>
            {helpLabel} ↗
          </a>
        )}
      </span>
    </div>
  )
}

function Select({ value, options, onChange }: { value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <div style={{ position: 'relative' }}>
      <select value={value} onChange={e => onChange(e.target.value)} style={{ ...inputStyle, appearance: 'none', paddingRight: 32, cursor: 'pointer' }}>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={13} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--muted-foreground)' }} />
    </div>
  )
}

function ModelInput({ value, suggestions, recommendedModel, onChange }: { value: string; suggestions: string[]; recommendedModel?: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div style={{ position: 'relative' }}>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        style={inputStyle}
      />
      {open && suggestions.length > 0 && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50, backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: 8, marginTop: 2, boxShadow: '0 8px 24px rgba(0,0,0,0.4)', overflow: 'hidden', maxHeight: 200, overflowY: 'auto' }}>
          {suggestions.map(s => (
            <button key={s} type="button" onMouseDown={() => { onChange(s); setOpen(false) }}
              style={{ width: '100%', padding: '7px 12px', border: 'none', backgroundColor: 'transparent', color: 'var(--foreground)', fontSize: 12, cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--accent)')}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                {recommendedModel === s && value !== s && (
                  <span style={{ fontSize: 9, fontWeight: 700, color: '#10b981', backgroundColor: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.25)', padding: '1px 5px', borderRadius: 99 }}>
                    Recomendado
                  </span>
                )}
                {value === s && <Check size={11} color="var(--primary)" />}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '8px 10px',
  borderRadius: 8, border: '1px solid var(--border)',
  backgroundColor: 'var(--muted)', color: 'var(--foreground)',
  fontSize: 13, outline: 'none',
}

const iconBtn: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  color: 'var(--muted-foreground)', padding: 4, borderRadius: 6, display: 'flex',
}
