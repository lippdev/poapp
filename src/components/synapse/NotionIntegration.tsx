'use client'

import { formatCount, formatUtcDate } from '@/lib/format-pt-br'

import { Database, LockKeyhole, Plug, Search } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState, useTransition, type ComponentPropsWithoutRef, type FormEvent } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import './notion-integration.css'

type RelationRole = 'product' | 'related'
type Mapping = {
  source_id: string
  kind: string
  properties: {
    title: string
    fields: Record<string, string>
    relations: { property_id: string; role: RelationRole }[]
  }
}

interface NotionIntegrationProps {
  workspaceId: string
  configured: boolean
  connection: { notion_workspace_name: string | null; connected_at: string | null } | null
  mappings: (Mapping & { watermark: string | null; visible_until: string | null })[]
}

type Property = { name: string; id: string; type: string }
type Source = { id: string; title: string; properties: Property[] }
type SourceResults = { sources: Source[]; complete: boolean }
type SyncResult = { count: number; full: boolean }
type Notice = { message: string; code?: string }
type FailureNotice = { message: string; code: string }
type OperationNotice = Notice & { action: string }
type DestructiveAction = { type: 'disconnect' } | { type: 'remove'; sourceId: string }

const kinds = {
  product: 'Produto',
  meeting: 'Reunião',
  memory: 'Memória',
  discovery: 'Descoberta',
  feedback: 'Feedback',
  user_story: 'História de usuário',
  task: 'Tarefa',
  decision: 'Decisão',
  stakeholder: 'Parte interessada',
  acceptance_criterion: 'Critério de aceitação',
}

const fields = {
  summary: 'Resumo',
  status: 'Status',
  objectives: 'Objetivos',
  business_context: 'Contexto de negócio',
  business_rules: 'Regras de negócio',
  acceptance_criteria: 'Critérios de aceitação',
  due_date: 'Data de vencimento',
  occurred_at: 'Data do evento',
  priority: 'Prioridade',
}



function formatDate(value: string | null) {
  const date = value && formatUtcDate(value, true)
  return date ? `${date} UTC` : null
}

function kindLabel(kind: string) {
  return Object.hasOwn(kinds, kind) ? kinds[kind as keyof typeof kinds] : kind
}

function endpoint(path: string, parameters?: Record<string, string>) {
  return `/api/synapse/notion/${path}${parameters ? `?${new URLSearchParams(parameters)}` : ''}`
}

class NotionRequestError extends Error {}

async function request(path: string, init?: RequestInit) {
  const response = await fetch(path, init).catch(() => {
    throw new NotionRequestError('NETWORK_ERROR')
  })
  if (!response.ok) {
    const body: { code?: unknown; error?: unknown } | null = await response.json().catch(() => null)
    const nested = body?.error && typeof body.error === 'object' && 'code' in body.error
      ? body.error.code
      : body?.error
    const code = [body?.code, nested].find((value): value is string => (
      typeof value === 'string' && /^[a-z][a-z0-9_-]{0,47}$/i.test(value) && !/^(?:ntn|secret)[_-]/i.test(value)
    ))
    throw new NotionRequestError(code ?? `HTTP_${response.status}`)
  }
  return response
}

async function readJson<T>(response: Response): Promise<T> {
  return response.json().catch(() => {
    throw new NotionRequestError('INVALID_RESPONSE')
  })
}

function failure(message: string, error: unknown): FailureNotice {
  const code = error instanceof NotionRequestError ? error.message : 'INVALID_RESPONSE'
  const reason = code.toLowerCase()
  let hint = 'Tente novamente. Se o problema persistir, informe o código do erro ao pedir ajuda.'
  if (reason === 'network_error') {
    hint = 'Verifique sua conexão com a internet e tente novamente.'
  } else if (reason.includes('rate_limit') || reason === 'http_429') {
    hint = 'O Notion limitou as solicitações. Aguarde um momento e tente novamente.'
  } else if (reason.includes('not_configured')) {
    hint = 'Peça à pessoa administradora para ativar a integração com o Notion.'
  } else if (reason.includes('not_connected') || reason.includes('token_expired') || reason === 'http_401') {
    hint = 'Recarregue as configurações e verifique a conexão com o Notion.'
  } else if (reason.includes('forbidden') || reason.includes('not_found') || reason === 'http_403' || reason === 'http_404') {
    hint = 'Verifique as permissões do espaço de trabalho e confirme que a fonte está compartilhada com a integração do Notion.'
  } else if (reason.includes('invalid_mapping') || reason === 'http_400') {
    hint = 'Confira a fonte e as propriedades selecionadas e tente novamente.'
  }
  return { message: `${message} ${hint}`, code }
}

function Feedback({ notice }: { notice: Notice }) {
  return notice.code ? (
    <p className="synapse-notion-feedback" role="alert">
      {notice.message} <code>{notice.code}</code>
    </p>
  ) : <p className="synapse-notion-feedback" role="status">{notice.message}</p>
}

function NotionSelect({ label, ...props }: ComponentPropsWithoutRef<'select'> & { label: string }) {
  const id = useId()
  return (
    <div className="synapse-notion-control">
      <label htmlFor={id}>{label}</label>
      <select {...props} id={id} className="synapse-notion-select" />
    </div>
  )
}

function InlineConfirmation({ message, label, busy, onConfirm, onCancel }: {
  message: string
  label: string
  busy: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const prompt = useRef<HTMLParagraphElement>(null)
  useEffect(() => { prompt.current?.focus() }, [])
  return (
    <div className="synapse-notion-confirm">
      <p ref={prompt} tabIndex={-1}>{message}</p>
      <div className="synapse-notion-actions">
        <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={onConfirm}>{label}</Button>
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCancel}>Cancelar</Button>
      </div>
    </div>
  )
}

function MappingEditor({ source, mapping, busy, saving, notice, onSave, onCancel }: {
  source: Source
  mapping: Mapping | undefined
  busy: boolean
  saving: boolean
  notice?: Notice
  onSave: (mapping: Mapping) => void
  onCancel: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const titleProperties = source.properties.filter(property => property.type === 'title')
  const fieldProperties = source.properties.filter(property => property.type !== 'title' && property.type !== 'relation')
  const relationProperties = source.properties.filter(property => property.type === 'relation')
  const savedProperties = mapping?.properties
  const missingTitle = savedProperties?.title && !titleProperties.some(property => property.id === savedProperties.title)
  const missingRelation = savedProperties?.relations.some(
    relation => !relationProperties.some(property => property.id === relation.property_id),
  )

  useEffect(() => { heading.current?.focus() }, [])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !titleProperties.length) return
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '')
    const kind = String(data.get('kind') ?? '')
    if (!titleProperties.some(property => property.id === title) || !Object.hasOwn(kinds, kind)) return
    const mappedFields: Record<string, string> = {}
    for (const field of Object.keys(fields)) {
      const value = data.get(field)
      if (typeof value === 'string' && fieldProperties.some(property => property.id === value)) {
        mappedFields[field] = value
      }
    }
    const relations = relationProperties.flatMap<Mapping['properties']['relations'][number]>(({ id }) => {
      const role = data.get(`relation:${id}`)
      return role === 'product' || role === 'related' ? [{ property_id: id, role }] : []
    })
    onSave({ source_id: source.id, kind, properties: { title, fields: mappedFields, relations } })
  }

  return (
    <form className="synapse-notion-editor" aria-labelledby={titleId} onSubmit={submit}>
      <h4 ref={heading} id={titleId} tabIndex={-1}>{mapping ? 'Editar mapeamento' : 'Novo mapeamento'} · {source.title || 'Fonte sem título'}</h4>
      <fieldset disabled={busy} className="synapse-notion-stack">
        <div className="synapse-notion-grid">
          <NotionSelect label="Tipo de entidade" name="kind" required defaultValue={mapping && Object.hasOwn(kinds, mapping.kind) ? mapping.kind : ''}>
            <option value="" disabled>Escolha um tipo de entidade</option>
            {Object.entries(kinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </NotionSelect>
          <NotionSelect label="Propriedade de título do Notion" name="title" required defaultValue={missingTitle ? '' : savedProperties?.title ?? titleProperties[0]?.id ?? ''}>
            <option value="" disabled>{missingTitle ? 'A propriedade de título salva não está disponível' : 'Escolha uma propriedade de título'}</option>
            {titleProperties.map(property => <option key={property.id} value={property.id}>{property.name}</option>)}
          </NotionSelect>
        </div>
        {!titleProperties.length && <p className="synapse-notion-muted">Esta fonte não tem uma propriedade de título. Escolha outra fonte.</p>}

        <details open={Boolean(savedProperties && Object.keys(savedProperties.fields).length)}>
          <summary>Campos opcionais</summary>
          {fieldProperties.length ? (
            <div className="synapse-notion-grid">
              {Object.entries(fields).map(([field, label]) => {
                const saved = savedProperties?.fields[field] ?? ''
                return (
                  <NotionSelect key={field} label={label} name={field} defaultValue={saved}>
                    <option value="">Não mapeado</option>
                    {saved && !fieldProperties.some(property => property.id === saved) && (
                      <option value={saved} disabled>Indisponível · o mapeamento será removido</option>
                    )}
                    {fieldProperties.map(property => (
                      <option key={property.id} value={property.id}>{property.name} ({property.type.replaceAll('_', ' ')})</option>
                    ))}
                  </NotionSelect>
                )
              })}
            </div>
          ) : <p className="synapse-notion-muted">Esta fonte não tem outras propriedades para mapear.</p>}
        </details>

        <details open={Boolean(savedProperties?.relations.length)}>
          <summary>Relações do Notion</summary>
          {missingRelation && <p className="synapse-notion-muted">Ao salvar, serão removidos os mapeamentos de relações que não existem mais no Notion.</p>}
          {relationProperties.length ? (
            <>
              <p className="synapse-notion-muted">Use Produto para vínculos com produtos e Relacionado para os demais.</p>
              <div className="synapse-notion-grid">
                {relationProperties.map(property => (
                  <NotionSelect
                    key={property.id}
                    label={property.name}
                    name={`relation:${property.id}`}
                    defaultValue={savedProperties?.relations.find(relation => relation.property_id === property.id)?.role ?? ''}
                  >
                    <option value="">Não mapeado</option>
                    <option value="product">Produto</option>
                    <option value="related">Relacionado</option>
                  </NotionSelect>
                ))}
              </div>
            </>
          ) : <p className="synapse-notion-muted">Esta fonte não tem propriedades de relação.</p>}
        </details>

        {notice && <Feedback notice={notice} />}
        <div className="synapse-notion-actions">
          <Button type="submit" size="sm" disabled={!titleProperties.length}>{saving ? 'Salvando…' : 'Salvar mapeamento'}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancelar</Button>
        </div>
      </fieldset>
    </form>
  )
}

function IntegrationPanel({ workspaceId, configured, connection, mappings }: NotionIntegrationProps) {
  const router = useRouter()
  const [refreshing, startRefresh] = useTransition()
  const [connecting, setConnecting] = useState(false)
  const [pending, setPending] = useState<string>()
  const [notice, setNotice] = useState<OperationNotice>()
  const [confirmation, setConfirmation] = useState<DestructiveAction>()
  const [search, setSearch] = useState({ query: '' })
  const [result, setResult] = useState<SourceResults | FailureNotice>()
  const [knownSources, setKnownSources] = useState<Map<string, Source>>(new Map())
  const [selectedId, setSelectedId] = useState('')
  const [editing, setEditing] = useState<Source>()
  const editorTrigger = useRef<HTMLButtonElement>(null)
  const labelId = useId()
  const busy = Boolean(pending) || refreshing
  const connected = Boolean(connection)

  useEffect(() => {
    if (!connected) return
    const controller = new AbortController()
    request(endpoint('sources', { workspace: workspaceId, query: search.query }), { signal: controller.signal })
      .then(response => readJson<SourceResults>(response))
      .then(data => {
        if (controller.signal.aborted) return
        if (!Array.isArray(data?.sources) || typeof data.complete !== 'boolean') {
          throw new NotionRequestError('INVALID_RESPONSE')
        }
        setKnownSources(previous => new Map([...previous, ...data.sources.map(source => [source.id, source] as const)]))
        setResult(data)
      })
      .catch(error => {
        if (!controller.signal.aborted) setResult(failure('Couldn’t load Notion sources.', error))
      })
    return () => controller.abort()
  }, [connected, search, workspaceId])

  function searchSources(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setSearch({ query: String(new FormData(event.currentTarget).get('query') ?? '').trim() })
    setResult(undefined)
    setSelectedId('')
  }

  async function mutate(name: string, errorMessage: string, action: () => Promise<string>) {
    if (busy) return
    setPending(name)
    setNotice(undefined)
    try {
      const message = await action()
      setConfirmation(undefined)
      setNotice({ action: name, message })
      startRefresh(() => router.refresh())
    } catch (error) {
      setNotice({ action: name, ...failure(errorMessage, error) })
    } finally {
      setPending(undefined)
    }
  }

  function post(path: string, payload: object) {
    return request(endpoint(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: workspaceId, ...payload }),
    })
  }

  function saveMapping(mapping: Mapping) {
    void mutate('save', 'Não foi possível salvar o mapeamento.', async () => {
      await post('mappings', { mapping })
      setEditing(undefined)
      return 'Mapeamento salvo. Sincronize a fonte para importar os registros.'
    })
  }

  function sync(source: string, full: boolean) {
    void mutate(`${full ? 'full' : 'sync'}:${source}`, 'Não foi possível sincronizar a fonte.', async () => {
      const data = await readJson<SyncResult>(await post('sync', { source, ...(full ? { full: true } : {}) }))
      if (!Number.isSafeInteger(data?.count) || data.count < 0 || typeof data.full !== 'boolean') {
        throw new NotionRequestError('INVALID_RESPONSE')
      }
      return `${data.full ? 'Sincronização completa concluída' : 'Sincronização concluída'}. ${formatCount(data.count, 'registro processado', 'registros processados')}.`
    })
  }

  function removeMapping(sourceId: string) {
    void mutate(`remove:${sourceId}`, 'Não foi possível remover o mapeamento.', async () => {
      await request(endpoint('mappings', { workspace: workspaceId, source: sourceId }), { method: 'DELETE' })
      if (editing?.id === sourceId) setEditing(undefined)
      return 'Mapeamento removido.'
    })
  }

  function disconnect() {
    void mutate('disconnect', 'Não foi possível desconectar o Notion.', async () => {
      await request(endpoint('connection', { workspace: workspaceId }), { method: 'DELETE' })
      setEditing(undefined)
      return 'Notion desconectado.'
    })
  }

  const sources = result && 'sources' in result ? result.sources : []
  const selectedSource = sources.find(source => source.id === selectedId)
  const connectedAt = formatDate(connection?.connected_at ?? null)
  const saveNotice = notice?.action === 'save' ? notice : undefined

  return (
    <section className="synapse-notion" aria-labelledby={labelId}>
      <header className="synapse-notion-header">
        <span className="synapse-notion-icon"><Database size={20} aria-hidden="true" /></span>
        <div className="synapse-notion-intro">
          <div className="synapse-notion-title">
            <h2 id={labelId}>Notion</h2>
            <Badge variant="secondary"><LockKeyhole size={11} aria-hidden="true" /> Somente leitura</Badge>
          </div>
          <p className="synapse-notion-muted">Traga para o Synapse as fontes do Notion que você escolher. O Synapse não altera os dados no Notion.</p>
        </div>
        {connection ? (
          <Badge variant="success">Conectado</Badge>
        ) : (
          <form method="post" action="/api/synapse/notion/authorize" onSubmit={() => setConnecting(true)}>
            <input type="hidden" name="workspace" value={workspaceId} />
            <Button type="submit" size="sm" disabled={!configured || busy || connecting}>
              <Plug size={14} aria-hidden="true" /> {connecting ? 'Abrindo o Notion…' : 'Conectar Notion'}
            </Button>
          </form>
        )}
      </header>

      {!configured && (
        <p className="synapse-notion-feedback">A autorização do Notion não está configurada. Peça à pessoa administradora para ativá-la.</p>
      )}
      {notice?.action === 'disconnect' && <Feedback notice={notice} />}
      {connection && (
        <>
          <div className="synapse-notion-block synapse-notion-row">
            <div>
              <h3>{connection.notion_workspace_name || 'Espaço de trabalho do Notion'}</h3>
              <p className="synapse-notion-muted">
                {connectedAt ? <>Conectado <time dateTime={connection.connected_at ?? undefined}>{connectedAt}</time></> : 'Espaço de trabalho do Notion conectado.'}
              </p>
            </div>
            {confirmation?.type === 'disconnect' ? (
              <InlineConfirmation
                message="Desconectar o Notion e interromper a sincronização deste espaço de trabalho?"
                label={pending === 'disconnect' ? 'Desconectando…' : 'Confirmar desconexão'}
                busy={busy}
                onConfirm={disconnect}
                onCancel={() => setConfirmation(undefined)}
              />
            ) : (
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmation({ type: 'disconnect' })}>Desconectar</Button>
            )}
          </div>

          <div className="synapse-notion-block synapse-notion-stack">
            <div>
              <h3>Mapeamentos de fontes <span className="synapse-notion-count">{mappings.length.toLocaleString('pt-BR')}</span></h3>
              <p className="synapse-notion-muted">Sincronize as alterações desde o último ponto de controle ou faça uma sincronização completa para ler a fonte inteira.</p>
            </div>
            {mappings.length ? (
              <ul className="synapse-notion-list">
                {mappings.map(mapping => {
                  const source = knownSources.get(mapping.source_id)
                  const name = source?.title || `Fonte ${mapping.source_id}`
                  const watermark = formatDate(mapping.watermark)
                  const visibleUntil = formatDate(mapping.visible_until)
                  return (
                    <li className="synapse-notion-row" key={mapping.source_id}>
                      <div>
                        <div className="synapse-notion-title">
                          <strong>{name}</strong> <Badge variant="secondary">{kindLabel(mapping.kind)}</Badge>
                        </div>
                        <p className="synapse-notion-muted">
                          {watermark ? <>Ponto de controle: <time dateTime={mapping.watermark ?? undefined}>{watermark}</time></> : 'Nenhum ponto de sincronização'}
                          {visibleUntil && <> · Visível até <time dateTime={mapping.visible_until ?? undefined}>{visibleUntil}</time></>}
                        </p>
                      </div>
                      {confirmation?.type === 'remove' && confirmation.sourceId === mapping.source_id ? (
                        <InlineConfirmation
                          message={`Remover o mapeamento de ${name}?`}
                          label={pending === `remove:${mapping.source_id}` ? 'Removendo…' : 'Confirmar remoção'}
                          busy={busy}
                          onConfirm={() => removeMapping(mapping.source_id)}
                          onCancel={() => setConfirmation(undefined)}
                        />
                      ) : (
                        <div className="synapse-notion-actions">
                          <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`Sincronizar alterações de ${name}`} onClick={() => sync(mapping.source_id, false)}>
                            {pending === `sync:${mapping.source_id}` ? 'Sincronizando…' : 'Sincronizar alterações'}
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Sincronização completa de ${name}`} onClick={() => sync(mapping.source_id, true)}>
                            {pending === `full:${mapping.source_id}` ? 'Sincronizando…' : 'Sincronização completa'}
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Remover mapeamento de ${name}`} onClick={() => setConfirmation({ type: 'remove', sourceId: mapping.source_id })}>Remover</Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="synapse-notion-muted">Nenhuma fonte mapeada. Encontre uma fonte abaixo para começar.</p>}
            {notice && notice.action !== 'disconnect' && notice.action !== 'save' && <Feedback notice={notice} />}
          </div>

          <div className="synapse-notion-block synapse-notion-stack">
            <div>
              <h3>Encontrar uma fonte do Notion</h3>
              <p className="synapse-notion-muted">Só aparecem fontes compartilhadas com a integração. Selecione uma fonte para adicionar ou editar um mapeamento.</p>
            </div>
            <form className="synapse-notion-split" onSubmit={searchSources} role="search" aria-label="Fontes do Notion">
              <label>
                Nome da fonte
                <Input type="search" name="query" placeholder="Buscar por nome" />
              </label>
              <Button type="submit" variant="outline" size="sm" disabled={busy}>
                <Search size={14} aria-hidden="true" /> Buscar
              </Button>
            </form>
            {!result ? (
              <p className="synapse-notion-muted" role="status">Carregando fontes do Notion…</p>
            ) : 'code' in result ? (
              <Feedback notice={result} />
            ) : (
              <>
                {!result.complete && (
                  <p className="synapse-notion-feedback" role="status">O Notion retornou uma lista parcial. Busque por nome para refinar os resultados.</p>
                )}
                {sources.length ? (
                  <div className="synapse-notion-split">
                    <NotionSelect label="Fontes disponíveis" value={selectedId} onChange={event => setSelectedId(event.target.value)}>
                      <option value="">Escolha uma fonte</option>
                      {sources.map(source => (
                        <option key={source.id} value={source.id}>
                          {source.title || 'Fonte sem título'}{mappings.some(mapping => mapping.source_id === source.id) ? ' (mapeada)' : ''}
                        </option>
                      ))}
                    </NotionSelect>
                    <Button ref={editorTrigger} type="button" size="sm" disabled={busy || !selectedSource} onClick={() => {
                      if (selectedSource) {
                        setNotice(undefined)
                        setEditing(selectedSource)
                      }
                    }}>Configurar fonte</Button>
                  </div>
                ) : <p className="synapse-notion-muted" role="status">Nenhuma fonte encontrada. Tente outro nome ou compartilhe uma base de dados com a integração no Notion.</p>}
              </>
            )}
            {editing && (
              <MappingEditor
                key={editing.id}
                source={editing}
                mapping={mappings.find(mapping => mapping.source_id === editing.id)}
                busy={busy}
                saving={pending === 'save'}
                notice={saveNotice?.code ? saveNotice : undefined}
                onSave={saveMapping}
                onCancel={() => {
                  setEditing(undefined)
                  if (saveNotice) setNotice(undefined)
                  editorTrigger.current?.focus()
                }}
              />
            )}
            {saveNotice && !saveNotice.code && <Feedback notice={saveNotice} />}
          </div>
        </>
      )}
    </section>
  )
}

export function NotionIntegration(props: NotionIntegrationProps) {
  return <IntegrationPanel key={props.workspaceId} {...props} />
}
