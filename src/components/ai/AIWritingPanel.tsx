'use client'
import { useState } from 'react'
import { X, Loader2, Check, Wand2, RefreshCw, ChevronLeft } from 'lucide-react'
import { AIConfig } from '@/lib/ai/types'
import { MarkdownContent } from '@/components/ui/MarkdownContent'
import { marked } from 'marked'
import { buildWriteMessages } from '@/lib/ai/write-prompts'
import { completeOllamaBrowser, isLocalHostname } from '@/lib/ai/ollama-browser'

type DraftFormat   = 'outline' | 'meeting' | 'daily' | 'research' | 'ooo' | 'proposal' | 'status' | 'email' | 'custom'
type ImproveFormat = 'improve_english' | 'formal' | 'concise' | 'expand' | 'rewrite'

const DRAFT_TEMPLATES: { key: DraftFormat; label: string; desc: string; emoji: string }[] = [
  { key: 'outline',  label: 'Sumário',        desc: 'Títulos e tópicos',   emoji: '📋' },
  { key: 'meeting',  label: 'Notas de reunião',   desc: 'Pauta, discussão e próximas ações', emoji: '🤝' },
  { key: 'daily',    label: 'Registro diário',       desc: 'Concluído, impedimentos e próximos passos',     emoji: '📅' },
  { key: 'research', label: 'Nota de pesquisa',   desc: 'Contexto, conclusões e fontes',emoji: '🔬' },
  { key: 'ooo',      label: 'E-mail de ausência',       desc: 'Resposta automática de ausência',     emoji: '✈️' },
  { key: 'proposal', label: 'Proposta',        desc: 'Problema, solução e cronograma',  emoji: '📊' },
  { key: 'status',   label: 'Relatório de andamento',   desc: 'Andamento, métricas e próximos passos',emoji: '📈' },
  { key: 'email',    label: 'Rascunho de e-mail',     desc: 'E-mail profissional',  emoji: '✉️' },
]

const IMPROVE_ACTIONS: { key: ImproveFormat; label: string; desc: string }[] = [
  { key: 'improve_english', label: 'Melhorar o inglês', desc: 'Corrigir a gramática e melhorar a clareza'     },
  { key: 'formal',          label: 'Tornar formal',     desc: 'Tom profissional'          },
  { key: 'concise',         label: 'Resumir',    desc: 'Remover excessos e manter o essencial'},
  { key: 'expand',          label: 'Expandir',          desc: 'Adicionar detalhes e exemplos'      },
  { key: 'rewrite',         label: 'Reescrever todo o texto',    desc: 'Melhorar a estrutura e a fluidez'     },
]

interface AIWritingPanelProps {
  config:         AIConfig
  noteTitle?:     string
  noteContent?:   string  // plain text for improve mode
  isEmpty:        boolean // true = draft mode, false = assist mode
  onInsert:       (html: string) => void  // appends / inserts at cursor
  onReplace:      (html: string) => void  // replaces entire note content
  onClose:        () => void
  initialFormat?: DraftFormat
}

function mdToHtml(md: string): string {
  return String(marked(md, { gfm: true, breaks: false }))
}

export function AIWritingPanel({
  config, noteTitle, noteContent, isEmpty,
  onInsert, onReplace, onClose, initialFormat,
}: AIWritingPanelProps) {
  const [phase,    setPhase]    = useState<'picker' | 'result'>('picker')
  const [format,   setFormat]   = useState<DraftFormat | ImproveFormat | null>(initialFormat ?? null)
  const [intent,   setIntent]   = useState(noteTitle ?? '')
  const [result,   setResult]   = useState('')
  const [loading,  setLoading]  = useState(false)
  const [error,    setError]    = useState<string | null>(null)

  async function generate(fmt: DraftFormat | ImproveFormat) {
    setFormat(fmt)
    setLoading(true); setError(null); setResult('')
    try {
      const body = isEmpty
        ? { config, mode: 'draft',   format: fmt, intent: intent.trim() || undefined, title: noteTitle }
        : { config, mode: 'improve', format: fmt, content: noteContent }
      if (config.provider === 'ollama' && !isLocalHostname()) {
        // On the live site the server cannot reach Ollama on the user's computer, so the browser talks to it directly.
        const built = buildWriteMessages(body)
        if ('error' in built) throw new Error(built.error)
        setResult(await completeOllamaBrowser(config, built.messages))
        setPhase('result')
        return
      }
      const res  = await fetch('/api/ai/write', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Não foi possível gerar o texto')
      setResult(data.result)
      setPhase('result')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha')
    } finally {
      setLoading(false)
    }
  }

  function handleInsert() {
    onInsert(mdToHtml(result))
    onClose()
  }

  function handleReplace() {
    onReplace(mdToHtml(result))
    onClose()
  }

  function handleRetry() {
    if (format) generate(format)
  }

  return (
    <div style={{
      position: 'fixed', right: 0, top: 0, bottom: 0, zIndex: 200,
      width: '100%', maxWidth: 380, backgroundColor: 'var(--card)',
      borderLeft: '1px solid var(--border)',
      boxShadow: '-12px 0 40px rgba(0,0,0,0.18)',
      display: 'flex', flexDirection: 'column',
      overflow: 'hidden',
    }}>

      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '14px 16px', borderBottom: '1px solid var(--border)', flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{
            width: 28, height: 28, borderRadius: 8,
            backgroundColor: 'color-mix(in srgb, var(--primary) 15%, transparent)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Wand2 size={14} color="var(--primary)" />
          </div>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: 'var(--foreground)' }}>Escrita com IA</p>
            <p style={{ margin: 0, fontSize: 10, color: 'var(--muted-foreground)' }}>
              {isEmpty ? 'Criar rascunho' : 'Melhorar texto existente'}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} style={iconBtnStyle}>
          <X size={14} />
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>

        {/* ── PICKER phase ── */}
        {phase === 'picker' && (
          <>
            {/* Intent field (draft mode only) */}
            {isEmpty && (
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'block', marginBottom: 6 }}>
                  Sobre o que você está escrevendo?
                </label>
                <input
                  value={intent}
                  onChange={e => setIntent(e.target.value)}
                  placeholder="Ex.: plano de auditoria de segurança do trimestre, reunião com a equipe…"
                  onKeyDown={e => { if (e.key === 'Enter' && intent.trim() && format) generate(format) }}
                  style={{
                    width: '100%', boxSizing: 'border-box',
                    padding: '8px 10px', borderRadius: 8, fontSize: 13,
                    border: '1px solid var(--border)', backgroundColor: 'var(--muted)',
                    color: 'var(--foreground)', outline: 'none', transition: 'border-color 0.12s',
                  }}
                  onFocus={e => (e.currentTarget.style.borderColor = 'var(--primary)')}
                  onBlur={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                  autoFocus
                />
              </div>
            )}

            {/* Template / action grid */}
            <div>
              <p style={{ margin: '0 0 8px', fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                {isEmpty ? 'Escolher um formato' : 'O que você quer fazer?'}
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {isEmpty
                  ? DRAFT_TEMPLATES.map(t => (
                    <TemplateCard
                      key={t.key}
                      emoji={t.emoji}
                      label={t.label}
                      desc={t.desc}
                      active={format === t.key}
                      loading={loading && format === t.key}
                      onClick={() => {
                        setFormat(t.key)
                        generate(t.key)
                      }}
                    />
                  ))
                  : IMPROVE_ACTIONS.map(a => (
                    <ActionCard
                      key={a.key}
                      label={a.label}
                      desc={a.desc}
                      loading={loading && format === a.key}
                      onClick={() => generate(a.key)}
                    />
                  ))
                }
              </div>
            </div>

            {/* Custom intent quick-generate for draft mode */}
            {isEmpty && (
              <button
                type="button"
                disabled={!intent.trim() || loading}
                onClick={() => generate('custom')}
                style={{
                  width: '100%', padding: '9px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                  border: 'none', cursor: intent.trim() && !loading ? 'pointer' : 'default',
                  backgroundColor: intent.trim() && !loading ? 'var(--primary)' : 'var(--muted)',
                  color: intent.trim() && !loading ? 'white' : 'var(--muted-foreground)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  transition: 'all 0.12s',
                }}
              >
                {loading && format === 'custom'
                  ? <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Escrevendo…</>
                  : <><Wand2 size={13} /> Criar rascunho a partir da descrição</>
                }
              </button>
            )}

            {/* Error */}
            {error && (
              <div style={{ padding: '8px 10px', borderRadius: 7, backgroundColor: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)', color: '#f87171', fontSize: 12 }}>
                {error}
              </div>
            )}

            {/* Loading spinner (for template click — no explicit generate button) */}
            {loading && format !== 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--muted-foreground)', fontSize: 12, padding: '4px 0' }}>
                <Loader2 size={13} style={{ animation: 'spin 1s linear infinite', color: 'var(--primary)' }} />
                <span>Escrevendo: {DRAFT_TEMPLATES.find(t => t.key === format)?.label ?? IMPROVE_ACTIONS.find(a => a.key === format)?.label}…</span>
              </div>
            )}
          </>
        )}

        {/* ── RESULT phase ── */}
        {phase === 'result' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button type="button" onClick={() => { setPhase('picker'); setResult('') }} style={iconBtnStyle}>
                <ChevronLeft size={14} />
              </button>
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Prévia
              </span>
              <button type="button" onClick={handleRetry} title="Gerar novamente" style={{ ...iconBtnStyle, marginLeft: 'auto' }}>
                <RefreshCw size={13} />
              </button>
            </div>

            {/* Generated content preview */}
            <div style={{
              flex: 1, padding: '12px 14px', borderRadius: 10,
              border: '1px solid var(--border)', backgroundColor: 'var(--muted)',
              fontSize: 13, lineHeight: 1.65, color: 'var(--foreground)',
              overflowY: 'auto', minHeight: 200,
            }}>
              <MarkdownContent>{result}</MarkdownContent>
            </div>

            {/* Apply buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <button
                type="button"
                onClick={isEmpty ? handleInsert : handleReplace}
                style={{
                  width: '100%', padding: '9px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600,
                  border: 'none', cursor: 'pointer', backgroundColor: 'var(--primary)', color: 'white',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                }}
              >
                <Check size={13} />
                {isEmpty ? 'Inserir na nota' : 'Substituir conteúdo da nota'}
              </button>
              {!isEmpty && (
                <button
                  type="button"
                  onClick={handleInsert}
                  style={{
                    width: '100%', padding: '8px 14px', borderRadius: 8, fontSize: 13, fontWeight: 500,
                    border: '1px solid var(--border)', cursor: 'pointer',
                    backgroundColor: 'transparent', color: 'var(--foreground)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
                  }}
                >
                  Adicionar ao fim da nota
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// ── Sub-components ──────────────────────────────────────────────

function TemplateCard({ emoji, label, desc, active, loading, onClick }: {
  emoji: string; label: string; desc: string; active: boolean; loading: boolean; onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 4,
        padding: '10px 11px', borderRadius: 9, textAlign: 'left', cursor: loading ? 'wait' : 'pointer',
        border: `1px solid ${active ? 'color-mix(in srgb, var(--primary) 50%, transparent)' : 'var(--border)'}`,
        backgroundColor: active ? 'color-mix(in srgb, var(--primary) 10%, transparent)' : 'var(--muted)',
        transition: 'all 0.12s',
      }}
      onMouseEnter={e => { if (!active) { e.currentTarget.style.backgroundColor = 'var(--accent)'; e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--primary) 35%, transparent)' } }}
      onMouseLeave={e => { if (!active) { e.currentTarget.style.backgroundColor = 'var(--muted)'; e.currentTarget.style.borderColor = 'var(--border)' } }}
    >
      <span style={{ fontSize: 16 }}>{loading ? '⏳' : emoji}</span>
      <span style={{ fontSize: 12, fontWeight: 600, color: active ? 'var(--primary)' : 'var(--foreground)' }}>{label}</span>
      <span style={{ fontSize: 10, color: 'var(--muted-foreground)', lineHeight: 1.3 }}>{desc}</span>
    </button>
  )
}

function ActionCard({ label, desc, loading, onClick }: {
  label: string; desc: string; loading: boolean; onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      style={{
        display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 3,
        padding: '10px 11px', borderRadius: 9, textAlign: 'left', cursor: loading ? 'wait' : 'pointer',
        border: '1px solid var(--border)', backgroundColor: 'var(--muted)',
        transition: 'all 0.12s',
      }}
      onMouseEnter={e => { e.currentTarget.style.backgroundColor = 'var(--accent)'; e.currentTarget.style.borderColor = 'color-mix(in srgb, var(--primary) 35%, transparent)' }}
      onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'var(--muted)'; e.currentTarget.style.borderColor = 'var(--border)' }}
    >
      {loading
        ? <Loader2 size={12} color="var(--primary)" style={{ animation: 'spin 1s linear infinite', marginBottom: 2 }} />
        : <Wand2 size={12} color="var(--primary)" style={{ marginBottom: 2 }} />
      }
      <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--foreground)' }}>{label}</span>
      <span style={{ fontSize: 10, color: 'var(--muted-foreground)', lineHeight: 1.3 }}>{desc}</span>
    </button>
  )
}

const iconBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none', cursor: 'pointer',
  color: 'var(--muted-foreground)', padding: 5, borderRadius: 6,
  display: 'flex', alignItems: 'center', transition: 'all 0.12s',
}
