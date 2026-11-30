export default function WorkspaceLoading() {
  return (
    <div className="grid w-full max-w-6xl gap-4 px-5 py-8 sm:px-8" role="status" aria-live="polite">
      <p className="text-sm text-[var(--muted-foreground)]">Carregando espaço de trabalho…</p>
      <div aria-hidden className="h-16 rounded-md border border-[var(--border)] bg-[var(--card)]" />
    </div>
  )
}
