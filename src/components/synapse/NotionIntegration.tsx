'use client'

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
  product: 'Product',
  meeting: 'Meeting',
  memory: 'Memory',
  discovery: 'Discovery',
  feedback: 'Feedback',
  user_story: 'User story',
  task: 'Task',
  decision: 'Decision',
  stakeholder: 'Stakeholder',
  acceptance_criterion: 'Acceptance criterion',
}

const fields = {
  summary: 'Summary',
  status: 'Status',
  objectives: 'Objectives',
  business_context: 'Business context',
  business_rules: 'Business rules',
  acceptance_criteria: 'Acceptance criteria',
  due_date: 'Due date',
  occurred_at: 'Occurred at',
  priority: 'Priority',
}

const dateFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

function formatDate(value: string | null) {
  if (!value) return null
  const time = Date.parse(value)
  return Number.isFinite(time) ? `${dateFormat.format(time)} UTC` : null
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
  let hint = 'Try again. If it keeps failing, use the error code when asking for help.'
  if (reason === 'network_error') {
    hint = 'Check your internet connection and try again.'
  } else if (reason.includes('rate_limit') || reason === 'http_429') {
    hint = 'Notion is limiting requests. Wait a moment and try again.'
  } else if (reason.includes('not_configured')) {
    hint = 'Ask your administrator to enable the Notion integration.'
  } else if (reason.includes('not_connected') || reason.includes('token_expired') || reason === 'http_401') {
    hint = 'Reload settings and check the Notion connection.'
  } else if (reason.includes('forbidden') || reason.includes('not_found') || reason === 'http_403' || reason === 'http_404') {
    hint = 'Check workspace permissions and make sure the source is shared with the Notion integration.'
  } else if (reason.includes('invalid_mapping') || reason === 'http_400') {
    hint = 'Check the source and property selections, then try again.'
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
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onCancel}>Cancel</Button>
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
      <h4 ref={heading} id={titleId} tabIndex={-1}>{mapping ? 'Edit mapping' : 'New mapping'} · {source.title || 'Untitled source'}</h4>
      <fieldset disabled={busy} className="synapse-notion-stack">
        <div className="synapse-notion-grid">
          <NotionSelect label="Entity type" name="kind" required defaultValue={mapping && Object.hasOwn(kinds, mapping.kind) ? mapping.kind : ''}>
            <option value="" disabled>Choose an entity type</option>
            {Object.entries(kinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
          </NotionSelect>
          <NotionSelect label="Notion title property" name="title" required defaultValue={missingTitle ? '' : savedProperties?.title ?? titleProperties[0]?.id ?? ''}>
            <option value="" disabled>{missingTitle ? 'Saved title property is unavailable' : 'Choose a title property'}</option>
            {titleProperties.map(property => <option key={property.id} value={property.id}>{property.name}</option>)}
          </NotionSelect>
        </div>
        {!titleProperties.length && <p className="synapse-notion-muted">This source has no title property. Choose another source.</p>}

        <details open={Boolean(savedProperties && Object.keys(savedProperties.fields).length)}>
          <summary>Optional fields</summary>
          {fieldProperties.length ? (
            <div className="synapse-notion-grid">
              {Object.entries(fields).map(([field, label]) => {
                const saved = savedProperties?.fields[field] ?? ''
                return (
                  <NotionSelect key={field} label={label} name={field} defaultValue={saved}>
                    <option value="">Not mapped</option>
                    {saved && !fieldProperties.some(property => property.id === saved) && (
                      <option value={saved} disabled>Unavailable · will be unmapped</option>
                    )}
                    {fieldProperties.map(property => (
                      <option key={property.id} value={property.id}>{property.name} ({property.type.replaceAll('_', ' ')})</option>
                    ))}
                  </NotionSelect>
                )
              })}
            </div>
          ) : <p className="synapse-notion-muted">This source has no extra properties to map.</p>}
        </details>

        <details open={Boolean(savedProperties?.relations.length)}>
          <summary>Notion relations</summary>
          {missingRelation && <p className="synapse-notion-muted">Saved relations that no longer exist in Notion will be unmapped when you save.</p>}
          {relationProperties.length ? (
            <>
              <p className="synapse-notion-muted">Use Product for links to products, or Related for any other link.</p>
              <div className="synapse-notion-grid">
                {relationProperties.map(property => (
                  <NotionSelect
                    key={property.id}
                    label={property.name}
                    name={`relation:${property.id}`}
                    defaultValue={savedProperties?.relations.find(relation => relation.property_id === property.id)?.role ?? ''}
                  >
                    <option value="">Not mapped</option>
                    <option value="product">Product</option>
                    <option value="related">Related</option>
                  </NotionSelect>
                ))}
              </div>
            </>
          ) : <p className="synapse-notion-muted">This source has no relation properties.</p>}
        </details>

        {notice && <Feedback notice={notice} />}
        <div className="synapse-notion-actions">
          <Button type="submit" size="sm" disabled={!titleProperties.length}>{saving ? 'Saving…' : 'Save mapping'}</Button>
          <Button type="button" size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>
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
    void mutate('save', 'Couldn’t save the mapping.', async () => {
      await post('mappings', { mapping })
      setEditing(undefined)
      return 'Mapping saved. Sync the source to import its entries.'
    })
  }

  function sync(source: string, full: boolean) {
    void mutate(`${full ? 'full' : 'sync'}:${source}`, 'Couldn’t sync the source.', async () => {
      const data = await readJson<SyncResult>(await post('sync', { source, ...(full ? { full: true } : {}) }))
      if (!Number.isSafeInteger(data?.count) || data.count < 0 || typeof data.full !== 'boolean') {
        throw new NotionRequestError('INVALID_RESPONSE')
      }
      return `${data.full ? 'Full sync' : 'Sync'} complete. ${data.count} ${data.count === 1 ? 'entry' : 'entries'} processed.`
    })
  }

  function removeMapping(sourceId: string) {
    void mutate(`remove:${sourceId}`, 'Couldn’t remove the mapping.', async () => {
      await request(endpoint('mappings', { workspace: workspaceId, source: sourceId }), { method: 'DELETE' })
      if (editing?.id === sourceId) setEditing(undefined)
      return 'Mapping removed.'
    })
  }

  function disconnect() {
    void mutate('disconnect', 'Couldn’t disconnect Notion.', async () => {
      await request(endpoint('connection', { workspace: workspaceId }), { method: 'DELETE' })
      setEditing(undefined)
      return 'Notion disconnected.'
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
            <Badge variant="secondary"><LockKeyhole size={11} aria-hidden="true" /> Read-only</Badge>
          </div>
          <p className="synapse-notion-muted">Bring selected Notion sources into Synapse. Synapse never writes to Notion.</p>
        </div>
        {connection ? (
          <Badge variant="success">Connected</Badge>
        ) : (
          <form method="post" action="/api/synapse/notion/authorize" onSubmit={() => setConnecting(true)}>
            <input type="hidden" name="workspace" value={workspaceId} />
            <Button type="submit" size="sm" disabled={!configured || busy || connecting}>
              <Plug size={14} aria-hidden="true" /> {connecting ? 'Opening Notion…' : 'Connect Notion'}
            </Button>
          </form>
        )}
      </header>

      {!configured && (
        <p className="synapse-notion-feedback">Notion authorization isn’t configured here. Ask your administrator to enable it.</p>
      )}
      {notice?.action === 'disconnect' && <Feedback notice={notice} />}
      {connection && (
        <>
          <div className="synapse-notion-block synapse-notion-row">
            <div>
              <h3>{connection.notion_workspace_name || 'Notion workspace'}</h3>
              <p className="synapse-notion-muted">
                {connectedAt ? <>Connected <time dateTime={connection.connected_at ?? undefined}>{connectedAt}</time></> : 'Notion workspace connected.'}
              </p>
            </div>
            {confirmation?.type === 'disconnect' ? (
              <InlineConfirmation
                message="Disconnect Notion and stop syncing this workspace?"
                label={pending === 'disconnect' ? 'Disconnecting…' : 'Confirm disconnect'}
                busy={busy}
                onConfirm={disconnect}
                onCancel={() => setConfirmation(undefined)}
              />
            ) : (
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setConfirmation({ type: 'disconnect' })}>Disconnect</Button>
            )}
          </div>

          <div className="synapse-notion-block synapse-notion-stack">
            <div>
              <h3>Source mappings <span className="synapse-notion-count">{mappings.length}</span></h3>
              <p className="synapse-notion-muted">Sync changes from the last checkpoint, or run a full sync to reread the entire source.</p>
            </div>
            {mappings.length ? (
              <ul className="synapse-notion-list">
                {mappings.map(mapping => {
                  const source = knownSources.get(mapping.source_id)
                  const name = source?.title || `Source ${mapping.source_id}`
                  const watermark = formatDate(mapping.watermark)
                  const visibleUntil = formatDate(mapping.visible_until)
                  return (
                    <li className="synapse-notion-row" key={mapping.source_id}>
                      <div>
                        <div className="synapse-notion-title">
                          <strong>{name}</strong> <Badge variant="secondary">{kindLabel(mapping.kind)}</Badge>
                        </div>
                        <p className="synapse-notion-muted">
                          {watermark ? <>Checkpoint: <time dateTime={mapping.watermark ?? undefined}>{watermark}</time></> : 'No sync checkpoint'}
                          {visibleUntil && <> · Visible until <time dateTime={mapping.visible_until ?? undefined}>{visibleUntil}</time></>}
                        </p>
                      </div>
                      {confirmation?.type === 'remove' && confirmation.sourceId === mapping.source_id ? (
                        <InlineConfirmation
                          message={`Remove the mapping for ${name}?`}
                          label={pending === `remove:${mapping.source_id}` ? 'Removing…' : 'Confirm removal'}
                          busy={busy}
                          onConfirm={() => removeMapping(mapping.source_id)}
                          onCancel={() => setConfirmation(undefined)}
                        />
                      ) : (
                        <div className="synapse-notion-actions">
                          <Button type="button" variant="outline" size="sm" disabled={busy} aria-label={`Sync changes for ${name}`} onClick={() => sync(mapping.source_id, false)}>
                            {pending === `sync:${mapping.source_id}` ? 'Syncing…' : 'Sync changes'}
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Full sync for ${name}`} onClick={() => sync(mapping.source_id, true)}>
                            {pending === `full:${mapping.source_id}` ? 'Syncing…' : 'Full sync'}
                          </Button>
                          <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Remove mapping for ${name}`} onClick={() => setConfirmation({ type: 'remove', sourceId: mapping.source_id })}>Remove</Button>
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="synapse-notion-muted">No sources mapped yet. Find a source below to get started.</p>}
            {notice && notice.action !== 'disconnect' && notice.action !== 'save' && <Feedback notice={notice} />}
          </div>

          <div className="synapse-notion-block synapse-notion-stack">
            <div>
              <h3>Find a Notion source</h3>
              <p className="synapse-notion-muted">Only sources shared with the integration appear here. Select a source to add or edit a mapping.</p>
            </div>
            <form className="synapse-notion-split" onSubmit={searchSources} role="search" aria-label="Notion sources">
              <label>
                Source name
                <Input type="search" name="query" placeholder="Search by name" />
              </label>
              <Button type="submit" variant="outline" size="sm" disabled={busy}>
                <Search size={14} aria-hidden="true" /> Search
              </Button>
            </form>
            {!result ? (
              <p className="synapse-notion-muted" role="status">Loading Notion sources…</p>
            ) : 'code' in result ? (
              <Feedback notice={result} />
            ) : (
              <>
                {!result.complete && (
                  <p className="synapse-notion-feedback" role="status">Notion returned a partial list. Search by name to narrow the results.</p>
                )}
                {sources.length ? (
                  <div className="synapse-notion-split">
                    <NotionSelect label="Available sources" value={selectedId} onChange={event => setSelectedId(event.target.value)}>
                      <option value="">Choose a source</option>
                      {sources.map(source => (
                        <option key={source.id} value={source.id}>
                          {source.title || 'Untitled source'}{mappings.some(mapping => mapping.source_id === source.id) ? ' (mapped)' : ''}
                        </option>
                      ))}
                    </NotionSelect>
                    <Button ref={editorTrigger} type="button" size="sm" disabled={busy || !selectedSource} onClick={() => {
                      if (selectedSource) {
                        setNotice(undefined)
                        setEditing(selectedSource)
                      }
                    }}>Configure source</Button>
                  </div>
                ) : <p className="synapse-notion-muted" role="status">No sources found. Try another name or share a database with the integration in Notion.</p>}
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
