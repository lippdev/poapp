'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { X, Plug, Copy, Check, Loader2, AlertCircle, KeyRound, Activity, Trash2, ShieldCheck } from 'lucide-react'

interface TokenRow {
  id: string
  name: string
  prefix: string
  expires_at: string
  revoked_at: string | null
  last_used_at: string | null
  use_count: number
  created_at: string
}

interface EventRow { tool: string; at: string }

type SetupTab = 'claude-code' | 'codex' | 'cursor' | 'claude-desktop'

const EXPIRY_CHOICES = [
  { days: 30, label: '30 dias' },
  { days: 90, label: '90 dias (recomendado)' },
  { days: 180, label: '180 dias' },
  { days: 365, label: '1 ano' },
]

const EXAMPLE_QUESTIONS = [
  'Use o Dotstell para listar minhas 5 notas mais recentes.',
  'Use o Dotstell para buscar [uma palavra] nas minhas notas e me dizer os títulos.',
  'Leia a nota [título] e resuma em 3 tópicos.',
  'Liste meus cadernos e quantas notas há em cada um.',
  'Quais etiquetas mais uso?',
  'Mostre minhas tarefas em aberto e quais vencem primeiro.',
  'Liste minhas notas de reunião e leia a mais recente. Mostre as decisões e as próximas ações.',
  'Busque [uma palavra] nos meus favoritos.',
  'Quem é [pessoa] nos meus contatos e quais notas estão vinculadas a ela?',
  'O que está vinculado à minha nota [título]?',
]

const TOOL_LABELS: Record<string, string> = {
  search_notes: 'Buscou notas', get_note: 'Leu uma nota', recent_notes: 'Listou notas recentes', list_meetings: 'Listou reuniões',
  search_bookmarks: 'Buscou favoritos', list_notebooks: 'Listou cadernos', list_tags: 'Listou etiquetas', notes_by_tag: 'Listou notas por etiqueta ou caderno', get_links: 'Leu vínculos',
  list_tasks: 'Listou tarefas', list_people: 'Listou pessoas', get_person: 'Leu um contato',
}

function ago(iso: string | null): string {
  if (!iso) return 'nunca'
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'agora mesmo'
  if (seconds < 3600) return `há ${Math.floor(seconds / 60)} min`
  if (seconds < 86_400) return `há ${Math.floor(seconds / 3600)} h`
  return `há ${Math.floor(seconds / 86_400)} ${seconds < 172_800 ? 'dia' : 'dias'}`
}

const dateOnly = (iso: string) => new Date(iso).toLocaleDateString('pt-BR', { year: 'numeric', month: 'short', day: 'numeric' })

function status(token: TokenRow): 'active' | 'revoked' | 'expired' {
  if (token.revoked_at) return 'revoked'
  return new Date(token.expires_at).getTime() <= Date.now() ? 'expired' : 'active'
}

function setupText(tab: SetupTab, url: string, token: string): string {
  if (tab === 'claude-code') {
    return `claude mcp add --transport http dotstell ${url} --header "Authorization: Bearer ${token}"`
  }
  if (tab === 'codex') {
    return `[mcp_servers.dotstell]
url = "${url}"
http_headers = { Authorization = "Bearer ${token}" }`
  }
  if (tab === 'cursor') {
    return JSON.stringify({ mcpServers: { dotstell: { url, headers: { Authorization: `Bearer ${token}` } } } }, null, 2)
  }
  return JSON.stringify({
    mcpServers: { dotstell: { command: 'npx', args: ['-y', 'mcp-remote', url, '--header', 'Authorization:${DOTSTELL_AUTH}'], env: { DOTSTELL_AUTH: `Bearer ${token}` } } },
  }, null, 2)
}

const SETUP_HELP: Record<SetupTab, string> = {
  'claude-code': 'Execute este comando uma vez no terminal.',
  codex: 'Adicione a ~/.codex/config.toml. O aplicativo, a CLI e a extensão de IDE do Codex leem esse arquivo.',
  cursor: 'Adicione a .cursor/mcp.json (ou abra Settings → MCP).',
  'claude-desktop': 'Adicione a claude_desktop_config.json. Requer Node.js; mcp-remote conecta o Claude Desktop a servidores remotos.',
}

const CONNECT_GUIDES: { tool: string; steps: string }[] = [
  { tool: 'Codex (aplicativo, CLI, extensão de IDE)', steps: 'Abra ~/.codex/config.toml (no Windows: C:\\Users\\<usuário>\\.codex\\config.toml), cole a configuração no fim, salve e reinicie o Codex. As três versões leem esse arquivo.' },
  { tool: 'Claude Code', steps: 'Execute o comando do Claude Code uma vez no terminal. Abra uma nova sessão e use /mcp para confirmar a conexão com dotstell.' },
  { tool: 'Cursor', steps: 'Cole o trecho em .cursor/mcp.json (ou em Settings → MCP → Add server) e reinicie o Cursor.' },
  { tool: 'Claude Desktop', steps: 'Instale o Node.js e cole o trecho em claude_desktop_config.json (Settings → Developer → Edit config). Feche e abra o Claude Desktop.' },
]

interface LoadResult { tokens: TokenRow[]; notSetUp: boolean; error: string | null }

async function loadTokens(): Promise<LoadResult> {
  try {
    const res = await fetch('/api/mcp-tokens')
    const data = await res.json().catch(() => ({}))
    if (res.status === 503 && data.notSetUp) return { tokens: [], notSetUp: true, error: null }
    if (!res.ok) throw new Error('Não foi possível carregar seus tokens.')
    return { tokens: data, notSetUp: false, error: null }
  } catch (err) {
    return { tokens: [], notSetUp: false, error: err instanceof Error ? err.message : 'Não foi possível carregar seus tokens.' }
  }
}

interface ConnectAIToolsModalProps {
  onClose: () => void
}

/** Create, copy once, list, revoke and review the activity of the tokens that let AI tools read notes (docs/MCP.md). */
export function ConnectAIToolsModal({ onClose }: ConnectAIToolsModalProps) {
  const [tokens, setTokens] = useState<TokenRow[] | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notSetUp, setNotSetUp] = useState(false)
  const [name, setName] = useState('')
  const [days, setDays] = useState(90)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [fresh, setFresh] = useState<{ token: string; name: string } | null>(null)
  const [tab, setTab] = useState<SetupTab>('claude-code')
  const [copied, setCopied] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [openActivity, setOpenActivity] = useState<string | null>(null)
  const [events, setEvents] = useState<Record<string, EventRow[] | 'loading' | 'error'>>({})
  const dialogRef = useRef<HTMLDivElement>(null)

  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/api/mcp`

  const apply = useCallback((result: LoadResult) => {
    setNotSetUp(result.notSetUp)
    setLoadError(result.error)
    setTokens(result.tokens)
  }, [])

  const load = useCallback(async () => apply(await loadTokens()), [apply])

  useEffect(() => {
    let live = true
    loadTokens().then(result => { if (live) apply(result) })
    return () => { live = false }
  }, [apply])

  useEffect(() => {
    dialogRef.current?.focus()
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function create() {
    setCreating(true); setCreateError(null)
    try {
      const res = await fetch('/api/mcp-tokens', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: name.trim(), days }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error('Não foi possível criar o token.')
      setFresh({ token: data.token, name: data.name })
      setName('')
      await load()
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Não foi possível criar o token.')
    } finally {
      setCreating(false)
    }
  }

  async function revoke(id: string) {
    setConfirming(null)
    const token = tokens?.find(t => t.id === id)
    const wasActive = !!token && status(token) === 'active'
    const res = await fetch(`/api/mcp-tokens/${id}`, { method: 'DELETE' })
    if (!res.ok) { setLoadError('Não foi possível atualizar o token. Tente novamente.'); return }
    setLoadError(null)
    if (fresh && token?.prefix === fresh.token.slice(0, 8)) setFresh(null)
    setNotice(wasActive
      ? `“${token?.name}” foi revogado. Nenhuma ferramenta pode mais usar esse token.`
      : `“${token?.name}” foi removido.`)
    setTimeout(() => setNotice(null), 8000)
    await load()
  }

  async function toggleActivity(id: string) {
    if (openActivity === id) { setOpenActivity(null); return }
    setOpenActivity(id)
    setEvents(prev => ({ ...prev, [id]: 'loading' }))
    try {
      const res = await fetch(`/api/mcp-tokens/${id}/events`)
      if (!res.ok) throw new Error()
      const rows: EventRow[] = await res.json()
      setEvents(prev => ({ ...prev, [id]: rows }))
    } catch {
      setEvents(prev => ({ ...prev, [id]: 'error' }))
    }
  }

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(key)
      setTimeout(() => setCopied(c => (c === key ? null : c)), 1800)
    } catch { /* clipboard blocked: the text stays selectable on screen */ }
  }

  const card: React.CSSProperties = { padding: 12, borderRadius: 10, border: '1px solid var(--border)', backgroundColor: 'var(--muted)' }
  const small: React.CSSProperties = { fontSize: 11, color: 'var(--muted-foreground)', lineHeight: 1.5 }
  const input: React.CSSProperties = { width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)', backgroundColor: 'var(--background)', color: 'var(--foreground)', fontSize: 13, boxSizing: 'border-box' }
  const code: React.CSSProperties = { margin: 0, padding: 10, borderRadius: 8, backgroundColor: 'var(--background)', border: '1px solid var(--border)', fontSize: 11, color: 'var(--foreground)', whiteSpace: 'pre-wrap', wordBreak: 'break-all', userSelect: 'all' }
  const ghost: React.CSSProperties = { padding: '5px 9px', borderRadius: 7, border: '1px solid var(--border)', backgroundColor: 'transparent', color: 'var(--foreground)', fontSize: 11, fontWeight: 500, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }

  const activeTokens = (tokens ?? []).filter(t => status(t) === 'active')
  const inactiveTokens = (tokens ?? []).filter(t => status(t) !== 'active')

  function renderToken(t: TokenRow) {
    const s = status(t)
    const isActive = s === 'active'
    const rows = events[t.id]
    return (
      <li key={t.id} style={{ ...card, opacity: isActive ? 1 : 0.75 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: 'var(--foreground)', overflowWrap: 'anywhere' }}>
              {t.name} <span style={small}>{t.prefix}…</span>
            </p>
            <p style={{ margin: '2px 0 0', ...small }}>
              {isActive ? `Vence em ${dateOnly(t.expires_at)}` : s === 'expired' ? `Venceu em ${dateOnly(t.expires_at)}` : `Revogado ${ago(t.revoked_at)}`}
              {' · '}último uso {ago(t.last_used_at)}{' · '}{t.use_count} {Number(t.use_count) === 1 ? 'solicitação' : 'solicitações'}
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            <button type="button" onClick={() => toggleActivity(t.id)} aria-expanded={openActivity === t.id} style={ghost}><Activity size={12} /> Atividade</button>
            {confirming === t.id ? (
              <>
                <button type="button" onClick={() => revoke(t.id)} style={{ ...ghost, borderColor: 'var(--destructive, #ef4444)', color: 'var(--destructive, #ef4444)' }}>{isActive ? 'Sim, revogar' : 'Sim, remover'}</button>
                <button type="button" onClick={() => setConfirming(null)} style={ghost}>Manter</button>
              </>
            ) : (
              <button type="button" onClick={() => setConfirming(t.id)} style={ghost}><Trash2 size={12} /> {isActive ? 'Revogar' : 'Remover'}</button>
            )}
          </div>
        </div>
        {openActivity === t.id && (
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
            {rows === 'loading' && <p style={small}>Carregando…</p>}
            {rows === 'error' && <p style={small}>Não foi possível carregar a atividade.</p>}
            {Array.isArray(rows) && rows.length === 0 && <p style={small}>Ainda sem uso. O histórico registra apenas qual ferramenta foi executada e quando, sem guardar o conteúdo lido.</p>}
            {Array.isArray(rows) && rows.length > 0 && (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxHeight: 140, overflowY: 'auto' }}>
                {rows.map((e, i) => <li key={i} style={{ ...small, display: 'flex', justifyContent: 'space-between' }}><span>{TOOL_LABELS[e.tool] ?? e.tool}</span><span>{ago(e.at)}</span></li>)}
              </ul>
            )}
          </div>
        )}
      </li>
    )
  }

  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12, backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="connect-ai-title"
        tabIndex={-1}
        style={{ backgroundColor: 'var(--card)', border: '1px solid var(--border)', borderRadius: 16, padding: '22px 22px 18px', width: '100%', maxWidth: 560, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 24px 64px rgba(0,0,0,0.6)', outline: 'none' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 10, background: 'color-mix(in srgb, var(--primary) 15%, transparent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Plug size={16} color="var(--primary)" />
            </div>
            <div>
              <p id="connect-ai-title" style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--foreground)' }}>Conectar ferramentas de IA (servidor MCP)</p>
              <p style={{ margin: 0, ...small }}>Permita que Codex, Claude e outras ferramentas de IA leiam suas notas</p>
            </div>
          </div>
          <button type="button" aria-label="Fechar" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--muted-foreground)', padding: 4 }}><X size={15} /></button>
        </div>

        <div style={{ ...card, display: 'flex', gap: 10, marginBottom: 14 }}>
          <ShieldCheck size={16} color="var(--primary)" style={{ flexShrink: 0, marginTop: 1 }} />
          <p style={{ margin: 0, ...small }}>
            Os tokens são de <strong>somente leitura</strong>: ferramentas conectadas podem buscar e ler suas notas, favoritos, cadernos, etiquetas, tarefas, pessoas, vínculos e reuniões, sem alterar ou excluir nada. Os tokens expiram e você pode revogá-los a qualquer momento. Só é guardado um identificador derivado do token, por isso ele é exibido uma vez. Trate-o como uma senha. O texto das notas é compartilhado com a ferramenta conectada e com o serviço de IA que ela usa.
          </p>
        </div>

        {notSetUp && (
          <div role="alert" style={{ ...card, display: 'flex', gap: 8, marginBottom: 14, borderColor: 'var(--destructive, #ef4444)' }}>
            <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} color="var(--destructive, #ef4444)" />
            <p style={{ margin: 0, ...small }}>Este servidor ainda não está configurado para MCP. O banco de dados precisa de <code>supabase/migrations/012_mcp.sql</code> (consulte docs/MCP.md).</p>
          </div>
        )}

        {!notSetUp && (
          <section aria-label="Novo token" style={{ marginBottom: 16 }}>
            <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: 'var(--foreground)' }}>Novo token</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                aria-label="Nome do token"
                placeholder="Nome, por exemplo: Claude Code no meu notebook"
                maxLength={60}
                value={name}
                onChange={e => setName(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && name.trim() && !creating) create() }}
                style={{ ...input, flex: '1 1 220px', width: 'auto' }}
              />
              <select aria-label="Expira após" value={days} onChange={e => setDays(Number(e.target.value))} style={{ ...input, width: 'auto', flex: '0 0 auto' }}>
                {EXPIRY_CHOICES.map(c => <option key={c.days} value={c.days}>{c.label}</option>)}
              </select>
              <button
                type="button"
                onClick={create}
                disabled={!name.trim() || creating}
                style={{ padding: '8px 14px', borderRadius: 8, border: 'none', backgroundColor: 'var(--primary)', color: 'white', fontSize: 13, fontWeight: 700, cursor: !name.trim() || creating ? 'default' : 'pointer', opacity: !name.trim() || creating ? 0.55 : 1, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                {creating ? <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> : <KeyRound size={13} />} Criar token
              </button>
            </div>
            {createError && <p role="alert" style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--destructive, #ef4444)' }}>{createError}</p>}
          </section>
        )}

        {fresh && (
          <section aria-label="Seu novo token" style={{ ...card, marginBottom: 16, borderColor: 'color-mix(in srgb, var(--primary) 45%, transparent)' }}>
            <p style={{ margin: '0 0 4px', fontSize: 12, fontWeight: 700, color: 'var(--foreground)' }}>Seu token para &ldquo;{fresh.name}&rdquo;</p>
            <p style={{ margin: '0 0 8px', ...small }}>Copie agora. Por segurança, o token não será exibido novamente. Se perdê-lo, revogue-o e crie outro.</p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'stretch', marginBottom: 12 }}>
              <pre aria-label="Token" style={{ ...code, flex: 1 }}>{fresh.token}</pre>
              <button type="button" onClick={() => copy('token', fresh.token)} style={ghost}>{copied === 'token' ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar</>}</button>
            </div>

            <div role="tablist" aria-label="Ferramenta a conectar" style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
              {([['claude-code', 'Claude Code'], ['codex', 'Codex'], ['cursor', 'Cursor'], ['claude-desktop', 'Claude Desktop']] as const).map(([key, label]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  style={{ ...ghost, backgroundColor: tab === key ? 'color-mix(in srgb, var(--primary) 18%, transparent)' : 'transparent', borderColor: tab === key ? 'var(--primary)' : 'var(--border)', fontWeight: tab === key ? 700 : 500 }}>
                  {label}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 }}>
              <p style={{ margin: 0, ...small }}>{SETUP_HELP[tab]}</p>
              <button type="button" onClick={() => copy('setup', setupText(tab, url, fresh.token))} style={{ ...ghost, flexShrink: 0 }}>{copied === 'setup' ? <><Check size={12} /> Copiado</> : <><Copy size={12} /> Copiar</>}</button>
            </div>
            <pre aria-label={`Configuração para ${tab}`} style={code}>{setupText(tab, url, fresh.token)}</pre>
          </section>
        )}

        <section aria-label="Seus tokens">
          <p style={{ margin: '0 0 8px', fontSize: 12, fontWeight: 700, color: 'var(--foreground)' }}>Seus tokens</p>
          {loadError && <p role="alert" style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--destructive, #ef4444)' }}>{loadError}</p>}
          {tokens === null && <p style={small}><Loader2 size={12} style={{ animation: 'spin 1s linear infinite', verticalAlign: 'middle' }} /> Carregando…</p>}
          {tokens?.length === 0 && !notSetUp && !loadError && <p style={small}>Nenhum token. Nada é compartilhado até você criar um.</p>}
          {notice && <p role="status" style={{ ...small, margin: '0 0 8px', color: 'var(--foreground)' }}>{notice}</p>}
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeTokens.map(renderToken)}
          </ul>
          {inactiveTokens.length > 0 && (
            <details style={{ marginTop: 10 }}>
              <summary style={{ cursor: 'pointer', ...small, fontWeight: 600 }}>Revogados e expirados ({inactiveTokens.length})</summary>
              <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                {inactiveTokens.map(renderToken)}
              </ul>
            </details>
          )}
        </section>

        <details style={{ ...card, marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700, color: 'var(--foreground)' }}>Como conectar cada ferramenta</summary>
          <p style={{ margin: '8px 0 6px', ...small }}>
            Crie um token acima e siga as etapas da sua ferramenta. O token e o endereço aparecem logo após a criação. Para conectar mais tarde, use o token com este endereço: <code>{url}</code>
          </p>
          <ol style={{ margin: 0, paddingLeft: 18, ...small, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {CONNECT_GUIDES.map(g => (
              <li key={g.tool}><strong>{g.tool}.</strong> {g.steps}</li>
            ))}
          </ol>
          <p style={{ margin: '8px 0 0', ...small }}>
            ChatGPT e claude.ai no navegador ainda não podem se conectar: eles precisam de um fluxo de login (OAuth) que o Dotstell ainda não oferece. Codex, Claude Code, Cursor e Claude Desktop são compatíveis. Após conectar, reinicie a ferramenta e pergunte: &ldquo;Use o Dotstell para listar meus cadernos.&rdquo;
          </p>
        </details>

        <details style={{ ...card, marginTop: 16 }}>
          <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 700, color: 'var(--foreground)' }}>O que posso perguntar?</summary>
          <p style={{ margin: '8px 0 6px', ...small }}>
            Diga &ldquo;use o Dotstell&rdquo; na primeira pergunta para indicar onde a ferramenta deve procurar. Troque as palavras entre colchetes pelas suas.
          </p>
          <ul style={{ margin: 0, paddingLeft: 18, listStyle: 'disc', ...small, display: 'flex', flexDirection: 'column', gap: 3 }}>
            {EXAMPLE_QUESTIONS.map(q => <li key={q}>{q}</li>)}
          </ul>
          <p style={{ margin: '8px 0 0', ...small }}>
            A busca usa as palavras que você informou. Tente usar uma palavra que apareça na nota. O assistente de reunião usa a etiqueta <code>meeting</code>. O acesso é somente leitura: a ferramenta não pode alterar nem excluir nada.
          </p>
        </details>
      </div>
    </div>
  )
}
