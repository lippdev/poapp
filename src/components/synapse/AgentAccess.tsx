'use client'

import { useState, type FormEvent } from 'react'

export function AgentAccess({ workspaceId }: { workspaceId: string }) {
  const [pending, setPending] = useState(false)
  const [token, setToken] = useState('')
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)

  async function createToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    setMessage('')
    setFailed(false)
    setPending(true)

    try {
      const response = await fetch('/api/synapse/mcp-tokens', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspace: workspaceId, name }),
      })
      if (!response.ok) throw new Error()
      const result: unknown = await response.json()
      if (!result || typeof result !== 'object' || !('token' in result) || typeof result.token !== 'string') throw new Error()
      setToken(result.token)
    } catch {
      setFailed(true)
      setMessage('Não foi possível criar o token. Verifique o acesso ao espaço e as migrações do Synapse e tente novamente.')
    } finally {
      setPending(false)
    }
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token)
      setFailed(false)
      setMessage('Token copiado.')
    } catch {
      setFailed(true)
      setMessage('Não foi possível copiar automaticamente. Selecione e copie o token manualmente.')
    }
  }

  return (
    <div className="grid max-w-lg gap-3">
      {token ? (
        <div className="grid gap-2">
          <p>Este token só é exibido uma vez. Guarde-o no gerenciador de segredos do seu cliente MCP.</p>
          <label htmlFor="synapse-token">Token do espaço de trabalho</label>
          <input id="synapse-token" className="synapse-input w-full" readOnly value={token} spellCheck={false} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="synapse-button" onClick={copyToken}>Copiar token</button>
            <button type="button" className="synapse-button" onClick={() => { setToken(''); setMessage('') }}>Ocultar token</button>
          </div>
        </div>
      ) : (
        <form className="grid gap-3" onSubmit={createToken}>
          <label className="grid gap-1.5">Nome do token
            <input name="name" maxLength={60} required className="synapse-input" placeholder="Meu agente de Product Ops" />
          </label>
          <button type="submit" disabled={pending} className="synapse-button w-fit">{pending ? 'Criando…' : 'Criar token de somente leitura'}</button>
        </form>
      )}
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    </div>
  )
}
