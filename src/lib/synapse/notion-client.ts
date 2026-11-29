import { setTimeout as sleep } from 'node:timers/promises'

const NOTION_ORIGIN = 'https://api.notion.com'
const NOTION_VERSION = '2026-03-11'
const MAX_ATTEMPTS = 3

type NotionRecord = Record<string, unknown>
type ReadOptions = { signal?: AbortSignal }
type PaginationOptions = ReadOptions & { pageSize?: number }

export type NotionProperty = NotionRecord & { id: string; type: string; has_more?: boolean }

export type NotionDataSource = NotionRecord & {
  object: 'data_source'
  id: string
  properties: Record<string, NotionProperty>
}

export type NotionPage = NotionRecord & {
  object: 'page'
  id: string
  in_trash?: boolean
  is_archived?: boolean
  last_edited_time: string
  parent: NotionRecord & { type: string; data_source_id?: string; database_id?: string }
  url: string
  properties: Record<string, NotionProperty>
}

export type NotionPropertyItem = NotionProperty & {
  object: 'property_item'
  relation?: { id: string }
}

type IncompleteReason = 'query_result_limit_reached' | 'partial_results' | 'unknown'

export type NotionListResult<T> = {
  results: T[]
} & ({ complete: true; incompleteReason: null } | { complete: false; incompleteReason: IncompleteReason })

export type NotionPageProperty = NotionPropertyItem | (NotionListResult<NotionPropertyItem> & {
  object: 'list'
  type: 'property_item'
  property_item: NotionProperty & { next_url: null }
})

export type NotionQueryOptions = PaginationOptions & {
  editedSince?: string
  editedBefore?: string
  propertyIds?: readonly string[]
}

export type NotionClientOptions = {
  fetch?: typeof fetch
  requestTimeoutMs?: number
  retryBudgetMs?: number
}

const errorMessages = {
  aborted: 'Notion request aborted.',
  http: 'Notion returned an HTTP error.',
  invalid_input: 'Invalid Notion request input.',
  invalid_response: 'Invalid Notion response.',
  network: 'Notion request failed.',
  pagination: 'Notion pagination did not advance.',
  timeout: 'Notion request timed out.',
}

export class NotionClientError extends Error {
  constructor(readonly code: keyof typeof errorMessages, readonly status?: number) {
    super(errorMessages[code])
    this.name = 'NotionClientError'
  }
}

function isRecord(value: unknown): value is NotionRecord {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0
}

function uuid(value: string): string {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{32}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(value)) {
    throw new NotionClientError('invalid_input')
  }
  return value.replace(/-/g, '').toLowerCase().replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
}

function decodePropertyId(value: string): string {
  if (typeof value !== 'string') throw new NotionClientError('invalid_input')
  try {
    const decoded = decodeURIComponent(value)
    if (decoded && decoded.isWellFormed() && decoded !== '.' && decoded !== '..') return decoded
  } catch {
    throw new NotionClientError('invalid_input')
  }
  throw new NotionClientError('invalid_input')
}

function isProperty(value: unknown): value is NotionProperty {
  return isRecord(value) && isString(value.id) && isString(value.type)
    && (value.has_more === undefined || typeof value.has_more === 'boolean')
}

function hasProperties(value: unknown): value is Record<string, NotionProperty> {
  return isRecord(value) && Object.values(value).every(isProperty)
}

function readDataSource(value: NotionRecord): NotionDataSource {
  if (value.object !== 'data_source' || !isString(value.id) || !hasProperties(value.properties)) {
    throw new NotionClientError('invalid_response')
  }
  return value as NotionDataSource
}

function readPage(value: NotionRecord): NotionPage | null {
  if (value.object !== 'page' || !isString(value.id)) throw new NotionClientError('invalid_response')
  if (Object.keys(value).every(key => key === 'object' || key === 'id')) return null
  if (!isString(value.last_edited_time) || !isString(value.url) || !hasProperties(value.properties)
    || (value.in_trash !== undefined && typeof value.in_trash !== 'boolean')
    || (value.is_archived !== undefined && typeof value.is_archived !== 'boolean')
    || !isRecord(value.parent) || !isString(value.parent.type)
    || (value.parent.data_source_id !== undefined && !isString(value.parent.data_source_id))
    || (value.parent.database_id !== undefined && !isString(value.parent.database_id))) {
    throw new NotionClientError('invalid_response')
  }
  return value as NotionPage
}

function readPropertyItem(value: NotionRecord): NotionPropertyItem {
  if (value.object !== 'property_item' || !isProperty(value)
    || (value.relation !== undefined && (!isRecord(value.relation) || !isString(value.relation.id)))
    || (value.type === 'relation' && value.relation === undefined)) {
    throw new NotionClientError('invalid_response')
  }
  return value as NotionPropertyItem
}

function pageSize(value = 100): number {
  if (!Number.isInteger(value) || value < 1 || value > 100) throw new NotionClientError('invalid_input')
  return value
}

async function collect<T>(
  read: (cursor?: string) => Promise<NotionRecord>,
  readItem: (value: NotionRecord) => T | null,
  first?: NotionRecord,
): Promise<{ result: NotionListResult<T>; final: NotionRecord }> {
  const results: T[] = []
  const cursors = new Set<string>()
  let reason: IncompleteReason | null = null
  let page = first ?? await read()
  for (;;) {
    if (page.object !== 'list' || !Array.isArray(page.results) || typeof page.has_more !== 'boolean') {
      throw new NotionClientError('invalid_response')
    }
    if (page.request_status !== undefined) {
      if (!isRecord(page.request_status)) throw new NotionClientError('invalid_response')
      if (page.request_status.type !== 'complete') {
        if (page.request_status.type === 'incomplete' && page.request_status.incomplete_reason === 'query_result_limit_reached') {
          reason = 'query_result_limit_reached'
        } else {
          reason ??= 'unknown'
        }
      }
    }
    for (const item of page.results) {
      if (!isRecord(item)) throw new NotionClientError('invalid_response')
      const value = readItem(item)
      if (value !== null) results.push(value)
      else reason ??= 'partial_results'
    }
    if (!page.has_more) {
      return {
        result: reason ? { results, complete: false, incompleteReason: reason } : { results, complete: true, incompleteReason: null },
        final: page,
      }
    }
    if (!isString(page.next_cursor) || cursors.has(page.next_cursor)) throw new NotionClientError('pagination')
    cursors.add(page.next_cursor)
    page = await read(page.next_cursor)
  }
}

function abortable<T>(signal: AbortSignal, run: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new NotionClientError('aborted'))
      return
    }
    const abort = () => reject(new NotionClientError('aborted'))
    signal.addEventListener('abort', abort, { once: true })
    void (async () => {
      try {
        resolve(await run())
      } catch (error) {
        reject(error)
      } finally {
        signal.removeEventListener('abort', abort)
      }
    })()
  })
}

export function createNotionClient(token: string, {
  fetch: fetcher = globalThis.fetch,
  requestTimeoutMs = 5_000,
  retryBudgetMs = 15_000,
}: NotionClientOptions = {}) {
  if (typeof token !== 'string' || !token || /\s/.test(token)
    || ![requestTimeoutMs, retryBudgetMs].every(value => Number.isInteger(value) && value > 0 && value <= 2_147_483_647)) {
    throw new NotionClientError('invalid_input')
  }

  async function request(url: URL, body: NotionRecord | undefined, signal?: AbortSignal): Promise<NotionRecord> {
    const deadline = performance.now() + retryBudgetMs
    let lastHttpError: NotionClientError | undefined
    for (let attempt = 1; ; attempt++) {
      if (signal?.aborted) throw new NotionClientError('aborted')
      const remainingMs = deadline - performance.now()
      if (remainingMs <= 0) throw lastHttpError ?? new NotionClientError('timeout')

      const controller = new AbortController()
      const attemptSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
      const timer = setTimeout(() => controller.abort(), Math.ceil(Math.min(remainingMs, requestTimeoutMs)))
      let retryAfter: string | null
      try {
        const response = await abortable(attemptSignal, () => fetcher(url, {
          method: body ? 'POST' : 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Notion-Version': NOTION_VERSION,
            ...(body ? { 'Content-Type': 'application/json' } : {}),
          },
          body: body ? JSON.stringify(body) : undefined,
          cache: 'no-store',
          redirect: 'error',
          signal: attemptSignal,
        }))
        if (response.ok) {
          const payload: unknown = await abortable(attemptSignal, async () => {
            try {
              return await response.json()
            } catch {
              throw new NotionClientError('invalid_response')
            }
          })
          if (!isRecord(payload)) throw new NotionClientError('invalid_response')
          return payload
        }

        retryAfter = response.headers.get('Retry-After')
        void response.body?.cancel().catch(() => {})
        lastHttpError = new NotionClientError('http', response.status)
      } catch (error) {
        if (signal?.aborted) throw new NotionClientError('aborted')
        if (controller.signal.aborted) throw new NotionClientError('timeout')
        if (error instanceof NotionClientError && error.code === 'invalid_response') {
          throw new NotionClientError('invalid_response')
        }
        throw new NotionClientError('network')
      } finally {
        clearTimeout(timer)
      }

      if ((lastHttpError.status !== 429 && lastHttpError.status !== 529) || attempt === MAX_ATTEMPTS) throw lastHttpError
      const delayMs = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) * 1_000 : 250 * 2 ** (attempt - 1)
      const retryAt = performance.now() + delayMs
      if (retryAt >= deadline) throw lastHttpError
      try {
        for (let waitMs = retryAt - performance.now(); waitMs > 0; waitMs = retryAt - performance.now()) {
          await sleep(Math.ceil(waitMs), undefined, { signal })
        }
      } catch {
        throw new NotionClientError('aborted')
      }
    }
  }

  return {
    /**
     * Search accessible data sources. Notion search is indexed and cannot prove
     * that a particular data source is inaccessible or provide a workspace inventory.
     */
    async listDataSources({ query, pageSize: limit, signal }: PaginationOptions & { query?: string } = {}) {
      const url = new URL('/v1/search', NOTION_ORIGIN)
      const page_size = pageSize(limit)
      const { result } = await collect(start_cursor => request(url, {
        query, filter: { property: 'object', value: 'data_source' }, page_size, start_cursor,
      }, signal), readDataSource)
      return result
    },

    async retrieveDataSource(dataSourceId: string, { signal }: ReadOptions = {}) {
      const id = uuid(dataSourceId)
      const source = readDataSource(await request(new URL(`/v1/data_sources/${id}`, NOTION_ORIGIN), undefined, signal))
      if (source.id.toLowerCase() !== id) throw new NotionClientError('invalid_response')
      return source
    },

    /**
     * Query rows, optionally within a last-edited time window [editedSince, editedBefore).
     * Notion caps each query at 10,000 results. Check complete before advancing a
     * checkpoint or reconciling deletions; narrow an incomplete incremental window
     * and retry. For large full reads Notion recommends created_time partitioning.
     */
    async queryDataSource(dataSourceId: string, { editedSince, editedBefore, propertyIds, pageSize: limit, signal }: NotionQueryOptions = {}) {
      const url = new URL(`/v1/data_sources/${uuid(dataSourceId)}/query`, NOTION_ORIGIN)
      for (const id of propertyIds ?? []) url.searchParams.append('filter_properties', decodePropertyId(id))
      const conditions = []
      if (editedSince !== undefined) conditions.push({ timestamp: 'last_edited_time', last_edited_time: { on_or_after: editedSince } })
      if (editedBefore !== undefined) conditions.push({ timestamp: 'last_edited_time', last_edited_time: { before: editedBefore } })
      const filter = conditions.length > 1 ? { and: conditions } : conditions[0]
      const page_size = pageSize(limit)
      const { result } = await collect(start_cursor => request(url, {
        result_type: 'page', page_size, start_cursor, filter,
        sorts: [{ timestamp: 'last_edited_time', direction: 'ascending' }],
      }, signal), readPage)
      return result
    },

    /**
     * When a page relation has has_more, replace its preview with this full list
     * rather than appending the list to the preview.
     */
    async retrievePageProperty(pageId: string, propertyId: string, { pageSize: limit, signal }: PaginationOptions = {}): Promise<NotionPageProperty> {
      const path = `/v1/pages/${uuid(pageId)}/properties/${encodeURIComponent(decodePropertyId(propertyId))}`
      const size = pageSize(limit)
      const read = (cursor?: string) => {
        const url = new URL(path, NOTION_ORIGIN)
        url.searchParams.set('page_size', String(size))
        if (cursor !== undefined) url.searchParams.set('start_cursor', cursor)
        return request(url, undefined, signal)
      }
      const first = await read()
      if (first.object === 'property_item') return readPropertyItem(first)
      const { result, final } = await collect(read, readPropertyItem, first)
      if (final.type !== 'property_item' || !isProperty(final.property_item)) throw new NotionClientError('invalid_response')
      return { ...result, object: 'list', type: 'property_item', property_item: { ...final.property_item, next_url: null } }
    },

    async retrieveTokenBot({ signal }: ReadOptions = {}): Promise<{ id: string; workspaceId: string }> {
      const user = await request(new URL('/v1/users/me', NOTION_ORIGIN), undefined, signal)
      if (user.object !== 'user' || user.type !== 'bot' || !isString(user.id)
        || !isRecord(user.bot) || !isString(user.bot.workspace_id)) {
        throw new NotionClientError('invalid_response')
      }
      return { id: user.id, workspaceId: user.bot.workspace_id }
    },
  }
}

export type NotionClient = ReturnType<typeof createNotionClient>
