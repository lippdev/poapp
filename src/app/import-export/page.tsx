'use client'
import { useState } from 'react'
import { Download, FileText, Users, CheckSquare, Bookmark, Database, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import { AppLayout } from '@/components/layout/AppLayout'
import { GitHubStarPrompt } from '@/components/engagement/GitHubStarPrompt'
import { PageContainer } from '@/components/layout/PageContainer'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { ImportCard } from '@/components/import/ImportCard'
import { createExportArchive, downloadBlob, type ExportProgress, type ExportSummary } from '@/lib/export'

const STAGE_LABEL: Record<ExportProgress['entity'], string> = {
  notebooks: 'notebooks', notes: 'notes', people: 'people', tasks: 'tasks', bookmarks: 'bookmarks', links: 'links',
}

const INCLUDED = [
  { icon: FileText,    text: 'Notas em arquivos Markdown, um por nota, com cadernos como pastas e links entre notas preservados' },
  { icon: Users,       text: 'Pessoas, com as notas e tarefas vinculadas a cada uma' },
  { icon: CheckSquare, text: 'Tarefas em lista de verificação e planilha (CSV)' },
  { icon: Bookmark,    text: 'Favoritos em uma lista e em um arquivo que qualquer navegador pode importar' },
  { icon: Database,    text: 'Um backup completo (JSON), que preserva tudo como está no Dotstell, incluindo cores e fontes' },
]

type Phase = 'idle' | 'working' | 'done' | 'error'

export default function SettingsPage() {
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [summary, setSummary] = useState<ExportSummary | null>(null)
  const [error, setError] = useState('')

  async function handleExport() {
    setPhase('working')
    setProgress(null)
    setError('')
    try {
      const { blob, fileName, summary } = await createExportArchive(setProgress)
      downloadBlob(blob, fileName)
      setSummary(summary)
      setPhase('done')
      toast.success('Exportação pronta')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível exportar os dados.')
      setPhase('error')
    }
  }

  const working = phase === 'working'

  return (
    <AppLayout>
      <PageContainer>
        <PageHeader title="Importar e exportar" description="Importe ou exporte suas notas quando quiser. Os dados são seus." />

        {/* Two equal cards side by side when there is room; stacked (import first) on phones and tablets. */}
        <div className="grid gap-5 items-stretch" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))' }}>
        <ImportCard />

        <Card className="h-full">
          <CardHeader>
            <CardTitle>Exportar seus dados</CardTitle>
            <p className="text-sm text-[var(--muted-foreground)]">
              Baixe todas as suas notas em um único ZIP com arquivos Markdown, CSV e JSON. Você pode abri-los em um editor de texto ou guardar como backup.
            </p>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col gap-2 mb-5">
              {INCLUDED.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5 text-sm text-[var(--foreground)]">
                  <Icon size={15} className="mt-0.5 flex-shrink-0 text-[var(--muted-foreground)]" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>

            <div className="flex items-center gap-3 flex-wrap">
              <Button onClick={handleExport} disabled={working} className="touch-target-sm">
                {working ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                {working ? 'Preparando exportação…' : phase === 'done' ? 'Exportar novamente' : 'Exportar tudo'}
              </Button>

              <div aria-live="polite" className="text-sm text-[var(--muted-foreground)]">
                {working && (progress
                  ? `Reading ${STAGE_LABEL[progress.entity]}… ${progress.fetched}`
                  : 'Iniciando…')}
                {phase === 'done' && summary && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--foreground)]">
                    <CheckCircle2 size={15} className="text-green-500" />
                    Baixado: {summary.notes} notas, {summary.people} pessoas, {summary.tasks} tarefas e {summary.bookmarks} favoritos.
                  </span>
                )}
                {phase === 'done' && summary && <GitHubStarPrompt variant="inline" />}
                {phase === 'error' && (
                  <span className="inline-flex items-center gap-1.5 text-[var(--destructive)]">
                    <AlertCircle size={15} />
                    {error}
                  </span>
                )}
              </div>
            </div>

            <p className="text-xs text-[var(--muted-foreground)] mt-4">
              A exportação não inclui as notas da lixeira. O navegador gera o ZIP, que não é armazenado em um servidor.
            </p>
          </CardContent>
        </Card>
        </div>
      </PageContainer>
    </AppLayout>
  )
}
