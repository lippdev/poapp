// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NotionIntegration } from './NotionIntegration'

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Props = ComponentProps<typeof NotionIntegration>
const workspaceId = 'workspace / 1'
const source = {
  id: 'source / 1',
  title: 'Decisions',
  properties: [
    { id: 'title-id', name: 'Name', type: 'title' },
    { id: 'summary%3A1', name: 'Notes', type: 'rich_text' },
    { id: 'product%3A1', name: 'Projects', type: 'relation' },
    { id: 'related%3A1', name: 'Discussion', type: 'relation' },
  ],
}
const saved: Props['mappings'][number] = {
  source_id: source.id,
  kind: 'decision',
  properties: {
    title: 'title-id',
    fields: { summary: 'summary%3A1' },
    relations: [{ property_id: 'product%3A1', role: 'product' }],
  },
  watermark: '2026-11-15T12:00:00Z',
  visible_until: '2026-12-15T12:00:00Z',
}
const connection = { notion_workspace_name: 'Product workspace', connected_at: '2026-11-01T12:00:00Z' }
const sourceResponse = () => Response.json({ sources: [source], complete: true })
const fetchMock = vi.fn<typeof fetch>()
let container: HTMLDivElement
let root: Root

async function render(overrides: Partial<Props> = {}) {
  await act(async () => root.render(
    <NotionIntegration workspaceId={workspaceId} configured connection={connection} mappings={[]} {...overrides} />,
  ))
}

function button(label: string, parent: ParentNode = container) {
  return Array.from(parent.querySelectorAll('button')).find(element => element.textContent?.trim() === label)!
}

async function click(label: string, parent?: ParentNode) {
  await act(async () => button(label, parent).click())
}

async function selectSource() {
  const select = container.querySelector<HTMLSelectElement>('select')!
  await act(async () => {
    select.value = source.id
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
  await click('Configurar fonte')
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
  refresh.mockReset()
  container = document.body.appendChild(document.createElement('div'))
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('NotionIntegration', () => {
  it('needs real authorization, with a native workspace POST only when configured', async () => {
    await render({ connection: null, configured: false })
    expect(button('Conectar Notion').disabled).toBe(true)
    expect(container.textContent).toContain('A autorização do Notion não está configurada')
    expect(fetchMock).not.toHaveBeenCalled()

    await render({ connection: null })
    const form = container.querySelector('form')!
    expect(form.getAttribute('method')).toBe('post')
    expect(form.getAttribute('action')).toBe('/api/synapse/notion/authorize')
    expect(Array.from(new FormData(form))).toEqual([['workspace', workspaceId]])
    expect(button('Conectar Notion').disabled).toBe(false)
    expect(container.textContent).toContain('Somente leitura')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('loads shared sources, reports partial results and ignores superseded searches', async () => {
    const initial = Promise.withResolvers<Response>()
    fetchMock.mockReturnValueOnce(initial.promise)
    fetchMock.mockResolvedValueOnce(Response.json({ sources: [source], complete: false }))

    await render()
    expect(container.textContent).toContain('Carregando fontes do Notion')
    expect(fetchMock).toHaveBeenNthCalledWith(
      1, '/api/synapse/notion/sources?workspace=workspace+%2F+1&query=', { signal: expect.any(AbortSignal) },
    )
    const form = container.querySelector<HTMLFormElement>('[role="search"]')!
    form.querySelector('input')!.value = '  Decisions & notes  '
    await act(async () => form.requestSubmit())
    expect(fetchMock).toHaveBeenNthCalledWith(
      2, '/api/synapse/notion/sources?workspace=workspace+%2F+1&query=Decisions+%26+notes', { signal: expect.any(AbortSignal) },
    )
    await act(async () => initial.resolve(Response.json({ sources: [], complete: true })))
    expect(container.textContent).toContain('O Notion retornou uma lista parcial')
    expect(container.querySelector('select')?.options[1].text).toBe('Decisions')
  })

  it('saves Notion property IDs, not labels, with only the requested fields and relation roles', async () => {
    fetchMock.mockResolvedValueOnce(sourceResponse()).mockResolvedValueOnce(new Response(null, { status: 204 }))
    await render()
    await selectSource()

    const form = button('Salvar mapeamento').form!
    expect(form.querySelector<HTMLSelectElement>('[name="title"]')?.value).toBe('title-id')
    expect(document.activeElement?.textContent).toBe('Novo mapeamento · Decisions')
    form.querySelector<HTMLSelectElement>('[name="kind"]')!.value = 'decision'
    form.querySelector<HTMLSelectElement>('[name="summary"]')!.value = 'summary%3A1'
    form.querySelector<HTMLSelectElement>('[name="relation:product%3A1"]')!.value = 'product'
    form.querySelector<HTMLSelectElement>('[name="relation:related%3A1"]')!.value = 'related'
    await click('Salvar mapeamento')

    const [url, options] = fetchMock.mock.calls[1]
    expect(url).toBe('/api/synapse/notion/mappings')
    expect(options).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'application/json' } })
    expect(JSON.parse(String(options?.body))).toEqual({
      workspace: workspaceId,
      mapping: {
        source_id: source.id,
        kind: 'decision',
        properties: {
          title: 'title-id',
          fields: { summary: 'summary%3A1' },
          relations: [
            { property_id: 'product%3A1', role: 'product' },
            { property_id: 'related%3A1', role: 'related' },
          ],
        },
      },
    })
    expect(refresh).toHaveBeenCalledOnce()
    expect(container.textContent).toContain('Mapeamento salvo')
  })

  it('prefills an existing mapping from server props', async () => {
    fetchMock.mockResolvedValueOnce(sourceResponse())
    await render({ mappings: [saved] })
    expect(container.textContent).toContain('Ponto de controle:')
    expect(container.textContent).toContain('Visível até')
    expect(container.querySelector('select')?.options[1].text).toBe('Decisions (mapeada)')
    await selectSource()

    const form = button('Salvar mapeamento').form!
    const data = new FormData(form)
    expect(data.get('kind')).toBe('decision')
    expect(data.get('summary')).toBe('summary%3A1')
    expect(data.get('relation:product%3A1')).toBe('product')
    await click('Cancelar', form)
    expect(document.activeElement).toBe(button('Configurar fonte'))
    expect(refresh).not.toHaveBeenCalled()
  })

  it('runs incremental and full sync and reports the mode returned by the server', async () => {
    const incremental = Promise.withResolvers<Response>()
    fetchMock.mockResolvedValueOnce(sourceResponse())
      .mockReturnValueOnce(incremental.promise)
      .mockResolvedValueOnce(Response.json({ count: 1, full: true }))
    await render({ mappings: [saved] })

    await click('Sincronizar alterações')
    expect(button('Sincronizando…').disabled).toBe(true)
    expect(button('Sincronização completa').disabled).toBe(true)
    await click('Sincronização completa')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await act(async () => incremental.resolve(Response.json({ count: 4, full: true })))
    expect(container.textContent).toContain('Sincronização completa concluída. 4 registros processados.')
    await click('Sincronização completa')

    for (const [index, body] of [[1, { workspace: workspaceId, source: source.id }], [
      2, { workspace: workspaceId, source: source.id, full: true },
    ]] as const) {
      const [url, options] = fetchMock.mock.calls[index]
      expect(url).toBe('/api/synapse/notion/sync')
      expect(options?.method).toBe('POST')
      expect(JSON.parse(String(options?.body))).toEqual(body)
    }
    expect(container.textContent).toContain('Sincronização completa concluída. 1 registro processado.')
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('asks for confirmation before removing a source or disconnecting the workspace', async () => {
    const removed = () => new Response(null, { status: 204 })
    fetchMock.mockResolvedValueOnce(sourceResponse()).mockResolvedValueOnce(removed()).mockResolvedValueOnce(removed())
    await render({ mappings: [saved] })

    await click('Remover')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await click('Cancelar')
    await click('Remover')
    await click('Confirmar remoção')
    expect(fetchMock).toHaveBeenNthCalledWith(
      2, '/api/synapse/notion/mappings?workspace=workspace+%2F+1&source=source+%2F+1', { method: 'DELETE' },
    )
    await click('Desconectar')
    expect(fetchMock).toHaveBeenCalledTimes(2)
    await click('Confirmar desconexão')
    expect(fetchMock).toHaveBeenNthCalledWith(
      3, '/api/synapse/notion/connection?workspace=workspace+%2F+1', { method: 'DELETE' },
    )
    await render({ connection: null })
    expect(container.textContent).toContain('Notion desconectado.')
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('shows an actionable error code without displaying arbitrary server details', async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'rate_limited' }, { status: 429 }))
      .mockResolvedValueOnce(sourceResponse())
      .mockResolvedValueOnce(Response.json({ error: 'Internal diagnostic value' }, { status: 500 }))
    await render({ mappings: [saved] })
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('rate_limited')
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Aguarde um momento')

    await click('Buscar')
    await click('Sincronizar alterações')
    const error = container.querySelector('[role="alert"]')?.textContent
    expect(error).toContain('HTTP_500')
    expect(error).not.toContain('Internal diagnostic value')
    expect(refresh).not.toHaveBeenCalled()
  })
})
