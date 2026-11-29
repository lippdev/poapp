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
      setMessage('Could not create a workspace token. Verify access and the Synapse migrations, then retry.')
    } finally {
      setPending(false)
    }
  }

  async function copyToken() {
    try {
      await navigator.clipboard.writeText(token)
      setFailed(false)
      setMessage('Token copied.')
    } catch {
      setFailed(true)
      setMessage('Could not copy automatically. Select and copy the token manually.')
    }
  }

  return (
    <div className="grid max-w-lg gap-3">
      {token ? (
        <div className="grid gap-2">
          <p>This token is shown once. Store it in your MCP client’s secret manager.</p>
          <label htmlFor="synapse-token">Workspace token</label>
          <input id="synapse-token" className="synapse-input font-mono w-full" readOnly value={token} spellCheck={false} />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="synapse-button" onClick={copyToken}>Copy token</button>
            <button type="button" className="synapse-button" onClick={() => { setToken(''); setMessage('') }}>Hide token</button>
          </div>
        </div>
      ) : (
        <form className="grid gap-3" onSubmit={createToken}>
          <label className="grid gap-1.5">Token name
            <input name="name" maxLength={60} required className="synapse-input" placeholder="My Product Ops agent" />
          </label>
          <button type="submit" disabled={pending} className="synapse-button w-fit">{pending ? 'Creating…' : 'Create read-only token'}</button>
        </form>
      )}
      {message && <p role={failed ? 'alert' : 'status'}>{message}</p>}
    </div>
  )
}
