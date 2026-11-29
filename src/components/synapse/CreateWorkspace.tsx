'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'

export function CreateWorkspace({ next = '/workspace' }: { next?: string }) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = new FormData(event.currentTarget).get('name')
    setSaving(true)
    setFailed(false)
    try {
      const response = await fetch('/api/synapse/workspaces', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      })
      if (!response.ok) throw new Error()
      const result: unknown = await response.json()
      const id = result && typeof result === 'object' && 'id' in result ? result.id : null
      if (typeof id !== 'string') throw new Error()
      router.replace(`${next}?workspace=${encodeURIComponent(id)}`)
      router.refresh()
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid max-w-sm gap-3">
      <label className="grid gap-1.5 text-sm">
        Workspace name
        <input name="name" required maxLength={80} placeholder="Product workspace" className="synapse-input" />
      </label>
      <button type="submit" disabled={saving} className="synapse-button w-fit">{saving ? 'Creating…' : 'Create workspace'}</button>
      {failed && <p role="alert" className="text-sm text-[var(--destructive)]">Unable to create a workspace. Try again.</p>}
    </form>
  )
}
