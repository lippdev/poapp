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
        Nome do espaço de trabalho
        <input name="name" required maxLength={80} placeholder="Espaço de trabalho de produto" className="synapse-input" />
      </label>
      <button type="submit" disabled={saving} className="synapse-button w-fit">{saving ? 'Criando…' : 'Criar espaço de trabalho'}</button>
      {failed && <p role="alert" className="text-sm text-[var(--destructive)]">Não foi possível criar um espaço de trabalho. Tente novamente.</p>}
    </form>
  )
}
