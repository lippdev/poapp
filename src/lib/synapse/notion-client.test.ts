import { describe, expect, it, vi } from 'vitest'
import { createNotionClient, NotionClientError } from './notion-client'

const token = 'notion-test-token'
const sourceId = '9edff136-cd0f-48c1-aa2f-bb7e889c5530'
const databaseId = '4bba6f7f-9d3a-4b8b-85c0-0a85fdbe8627'
const pageId = '60226733-8b9d-4d87-adeb-3bf13a80fe17'
const workspaceId = '50fb6e0d-de08-48dc-8de3-145fd43c31e1'
const botId = 'bedea3c9-1f07-4e4b-a7ae-5242eeed5727'
const propertyId = 'r%5C%3A%2F'
const source = { object: 'data_source', id: sourceId, properties: { Links: { id: propertyId, type: 'relation' } } }
const page = {
  object: 'page',
  id: pageId,
  parent: { type: 'data_source_id', data_source_id: sourceId, database_id: databaseId },
  url: 'https://www.notion.so/Example',
  last_edited_time: '2026-09-01T01:02:03.123Z',
  properties: { Links: { id: propertyId, type: 'relation', relation: [{ id: sourceId }], has_more: true } },
}

function list(results: unknown[], cursor: string | null = null, extra = {}) {
  return Response.json({ object: 'list', results, has_more: cursor !== null, next_cursor: cursor, ...extra })
}

function setup(...responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>()
  for (const response of responses) fetch.mockResolvedValueOnce(response)
  return { fetch, client: createNotionClient(token, { fetch }) }
}

function requestAt(fetch: ReturnType<typeof setup>['fetch'], index: number) {
  const [input, init] = fetch.mock.calls[index]
  return { url: new URL(String(input)), init, body: init?.body ? JSON.parse(String(init.body)) : undefined }
}

function relationList(ids: string[], cursor: string | null = null) {
  return list(ids.map(id => ({ object: 'property_item', id: propertyId, type: 'relation', relation: { id } })), cursor, {
    type: 'property_item',
    property_item: { id: propertyId, type: 'relation', relation: {}, next_url: cursor ? 'https://external.example/next' : null },
  })
}

describe('Notion read client', () => {
  it('uses only the read endpoints and pins origin, version, no cache and no redirects', async () => {
    const identity = { object: 'user', type: 'bot', id: botId, bot: { workspace_id: workspaceId, owner: { email: 'private@example.test' } } }
    const { client, fetch } = setup(list([source], 'search?%cursor'), list([]), Response.json(source), list([page]), relationList([]), Response.json(identity))
    expect(Object.keys(client).sort()).toEqual(['listDataSources', 'queryDataSource', 'retrieveDataSource', 'retrievePageProperty', 'retrieveTokenBot'].sort())
    expect(await client.listDataSources({ query: 'Projects' })).toEqual({ results: [source], complete: true, incompleteReason: null })
    expect(await client.retrieveDataSource(sourceId)).toEqual(source)
    await client.queryDataSource(sourceId)
    await client.retrievePageProperty(pageId, propertyId)
    expect(await client.retrieveTokenBot()).toEqual({ id: botId, workspaceId })

    expect(fetch.mock.calls.map((_, i) => {
      const { url, init } = requestAt(fetch, i)
      const headers = new Headers(init?.headers)
      expect(url.origin).toBe('https://api.notion.com')
      expect(url.href).not.toContain(token)
      expect(headers.get('Notion-Version')).toBe('2026-03-11')
      expect(headers.get('Authorization')).toBe(`Bearer ${token}`)
      expect(init).toMatchObject({ cache: 'no-store', redirect: 'error' })
      return [init?.method, url.pathname]
    })).toEqual([
      ['POST', '/v1/search'],
      ['POST', '/v1/search'],
      ['GET', `/v1/data_sources/${sourceId}`],
      ['POST', `/v1/data_sources/${sourceId}/query`],
      ['GET', `/v1/pages/${pageId}/properties/${propertyId}`],
      ['GET', '/v1/users/me'],
    ])
    expect(requestAt(fetch, 0).body).toMatchObject({ query: 'Projects', filter: { property: 'object', value: 'data_source' } })
    expect(requestAt(fetch, 1).body).toMatchObject({ query: 'Projects', start_cursor: 'search?%cursor' })
  })

  it('queries incremental windows by data source and projects property IDs without changing the opaque cursor', async () => {
    const cursor = ' A/+=%2F?ß# '
    const { client, fetch } = setup(list([], cursor), list([page]))
    const editedSince = '2026-09-01T00:00:00.123Z'
    const editedBefore = '2026-09-02T00:00:00.000Z'
    expect(await client.queryDataSource(sourceId, { editedSince, editedBefore, propertyIds: [propertyId, 'title'], pageSize: 5 })).toEqual({
      results: [page], complete: true, incompleteReason: null,
    })
    const first = requestAt(fetch, 0)
    const second = requestAt(fetch, 1)
    expect(first.url.href).toBe(`https://api.notion.com/v1/data_sources/${sourceId}/query?filter_properties=${propertyId}&filter_properties=title`)
    expect(second.url.href).toBe(first.url.href)
    expect(first.body).toEqual({
      page_size: 5,
      result_type: 'page',
      filter: {
        and: [
          { timestamp: 'last_edited_time', last_edited_time: { on_or_after: editedSince } },
          { timestamp: 'last_edited_time', last_edited_time: { before: editedBefore } },
        ],
      },
      sorts: [{ timestamp: 'last_edited_time', direction: 'ascending' }],
    })
    expect(second.body).toEqual({ ...first.body, start_cursor: cursor })
  })

  it.each([true, false])('propagates the query cap even with has_more=%s', async firstPageHasMore => {
    const incomplete = { request_status: { type: 'incomplete', incomplete_reason: 'query_result_limit_reached' } }
    const first = list([page], firstPageHasMore ? 'next' : null, incomplete)
    const { client } = setup(first, ...(firstPageHasMore ? [list([])] : []))
    expect(await client.queryDataSource(sourceId)).toEqual({
      results: [page], complete: false, incompleteReason: 'query_result_limit_reached',
    })
  })

  it('does not mistake partial page references for complete rows', async () => {
    const { client } = setup(list([{ object: 'page', id: pageId }, page]))
    expect(await client.queryDataSource(sourceId)).toEqual({
      results: [page], complete: false, incompleteReason: 'partial_results',
    })
  })

  it('paginates relation items beyond 25 by property ID without following the next URL', async () => {
    const ids = Array.from({ length: 31 }, (_, index) => `56385b53-9fd6-4fc3-8cf9-${String(index).padStart(12, '0')}`)
    const cursor = 'r%2F/+ ='
    const { client, fetch } = setup(relationList(ids.slice(0, 25), cursor), relationList(ids.slice(25)))
    const result = await client.retrievePageProperty(pageId, propertyId, { pageSize: 25 })
    expect(result.object).toBe('list')
    if (result.object !== 'list') throw new Error('Expected a paginated relation')
    expect(result.complete).toBe(true)
    expect(result.results.map(item => item.relation)).toEqual(ids.map(id => ({ id })))
    expect(result.property_item).toEqual({ id: propertyId, type: 'relation', relation: {}, next_url: null })
    const second = requestAt(fetch, 1)
    expect(second.url.pathname).toBe(`/v1/pages/${pageId}/properties/${propertyId}`)
    expect(second.url.origin).toBe('https://api.notion.com')
    expect(second.url.searchParams.get('start_cursor')).toBe(cursor)
    expect(second.url.searchParams.get('page_size')).toBe('25')
  })

  it('preserves scalar property item shape', async () => {
    const scalar = { object: 'property_item', id: 'date', type: 'date', date: { start: '2026-11-27' } }
    const { client } = setup(Response.json(scalar))
    expect(await client.retrievePageProperty(pageId, 'date')).toEqual(scalar)
  })

  it('rejects cycles and non-progress in query and property pagination', async () => {
    const query = setup(list([], 'first'), list([], 'second'), list([], 'first'))
    await expect(query.client.queryDataSource(sourceId)).rejects.toMatchObject({ code: 'pagination' })
    expect(query.fetch).toHaveBeenCalledTimes(3)
    const property = setup(relationList([], 'same'), relationList([], 'same'))
    await expect(property.client.retrievePageProperty(pageId, propertyId)).rejects.toMatchObject({ code: 'pagination' })
    expect(property.fetch).toHaveBeenCalledTimes(2)
    const malformed = setup(list([], null, { has_more: true }))
    await expect(malformed.client.listDataSources()).rejects.toMatchObject({ code: 'pagination' })
  })

  it('rejects path-like source IDs and dot-segment property IDs without fetching', async () => {
    const { client, fetch } = setup()
    await expect(client.retrieveDataSource('https://external.example/v1/data_sources')).rejects.toMatchObject({ code: 'invalid_input' })
    await expect(client.retrievePageProperty(pageId, '%2E%2E')).rejects.toMatchObject({ code: 'invalid_input' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('does not verify a different source or a bot missing its workspace ID', async () => {
    const { client } = setup(Response.json({ ...source, id: databaseId }), Response.json({ object: 'user', type: 'bot', id: botId, bot: {} }))
    await expect(client.retrieveDataSource(sourceId)).rejects.toMatchObject({ code: 'invalid_response' })
    await expect(client.retrieveTokenBot()).rejects.toMatchObject({ code: 'invalid_response' })
  })
})

describe('Notion request handling', () => {
  it('honors Retry-After in seconds before retrying the same request', async () => {
    const { fetch, client } = setup(new Response(null, { status: 429, headers: { 'Retry-After': '1' } }), list([page]))
    const start = performance.now()
    await expect(client.queryDataSource(sourceId)).resolves.toMatchObject({ complete: true })
    expect(performance.now() - start).toBeGreaterThanOrEqual(1_000)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(requestAt(fetch, 0).url.href).toBe(requestAt(fetch, 1).url.href)
    expect(requestAt(fetch, 0).body).toEqual(requestAt(fetch, 1).body)
  })

  it('also retries Notion service overload', async () => {
    const { fetch, client } = setup(new Response(null, { status: 529, headers: { 'Retry-After': '0' } }), list([]))
    await expect(client.listDataSources()).resolves.toMatchObject({ complete: true })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('bounds retry attempts and does not shorten delays beyond the retry budget', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => new Response(null, { status: 429, headers: { 'Retry-After': '0' } }))
    const client = createNotionClient(token, { fetch })
    await expect(client.listDataSources()).rejects.toMatchObject({ code: 'http', status: 429 })
    expect(fetch).toHaveBeenCalledTimes(3)

    const longWait = setup(new Response(null, { status: 429, headers: { 'Retry-After': '60' } }))
    const limited = createNotionClient(token, { fetch: longWait.fetch, retryBudgetMs: 20 })
    await expect(limited.listDataSources()).rejects.toMatchObject({ code: 'http', status: 429 })
    expect(longWait.fetch).toHaveBeenCalledTimes(1)
  })

  it.each(['fetch', 'body'])('expires the request timeout while waiting for %s', async stage => {
    const never = new Promise<never>(() => {})
    const fetch = vi.fn<typeof globalThis.fetch>()
    if (stage === 'fetch') fetch.mockReturnValue(never)
    else {
      const response = new Response()
      vi.spyOn(response, 'json').mockReturnValue(never)
      fetch.mockResolvedValue(response)
    }
    const client = createNotionClient(token, { fetch, requestTimeoutMs: 15 })
    await expect(client.listDataSources()).rejects.toMatchObject({ code: 'timeout' })
    expect(requestAt(fetch, 0).init?.signal?.aborted).toBe(true)
  })

  it('does not issue a request when its caller signal is aborted', async () => {
    const { client, fetch } = setup()
    const signal = AbortSignal.abort(new Error(token))
    await expect(client.listDataSources({ signal })).rejects.toMatchObject({ code: 'aborted', message: 'Notion request aborted.' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('aborts during Retry-After without leaking the caller abort reason', async () => {
    const controller = new AbortController()
    const { client, fetch } = setup(new Response(null, { status: 429, headers: { 'Retry-After': '10' } }))
    const result = client.listDataSources({ signal: controller.signal })
    await new Promise(resolve => setTimeout(resolve, 0))
    controller.abort(new Error(token))
    await expect(result).rejects.toMatchObject({ code: 'aborted', message: 'Notion request aborted.' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([302, 401, 403, 404, 500])('does not read or expose the HTTP %s response body', async status => {
    const response = new Response(JSON.stringify({ message: token }), {
      status, headers: { Location: 'https://external.example/redirect' },
    })
    const json = vi.spyOn(response, 'json')
    const text = vi.spyOn(response, 'text')
    const { client, fetch } = setup(response)
    const error = await client.retrieveDataSource(sourceId).catch((error: unknown) => error)
    expect(error).toBeInstanceOf(NotionClientError)
    expect(error).toMatchObject({ code: 'http', status })
    expect(String(error)).not.toContain(token)
    expect(JSON.stringify(error)).not.toContain(token)
    expect(error).not.toHaveProperty('cause')
    expect(json).not.toHaveBeenCalled()
    expect(text).not.toHaveBeenCalled()
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does not expose rejected fetch or JSON parse error details', async () => {
    const invalid = setup(new Response(token))
    await expect(invalid.client.listDataSources()).rejects.toMatchObject({ code: 'invalid_response', message: 'Invalid Notion response.' })
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new Error(token))
    const error = await createNotionClient(token, { fetch }).listDataSources().catch((error: unknown) => error)
    expect(error).toMatchObject({ code: 'network', message: 'Notion request failed.' })
    expect(error).not.toHaveProperty('cause')
  })
})
