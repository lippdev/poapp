import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { getWorkspacePage } from '@/lib/synapse/navigation'
import { RecordWorkspacePage } from '@/components/synapse/RecordWorkspacePage'
import { RECORD_SECTIONS, type WorkspaceSearch } from '@/components/synapse/WorkspaceData'

type WorkspacePageProps = { params: Promise<{ slug: string }>; searchParams: Promise<WorkspaceSearch> }

export async function generateMetadata({ params }: WorkspacePageProps): Promise<Metadata> {
  const page = getWorkspacePage((await params).slug)
  return page ? { title: page.label } : {}
}

export default async function WorkspaceSectionPage({ params, searchParams }: WorkspacePageProps) {
  const { slug } = await params
  const page = getWorkspacePage(slug)
  if (!page) notFound()
  if (Object.hasOwn(RECORD_SECTIONS, slug)) return <RecordWorkspacePage section={slug} filters={await searchParams} />

  const Icon = page.icon
  return (
    <div className="synapse-page">
      <header className="synapse-page-heading">
        <h1>{page.label}</h1>
        <p>{page.description}</p>
      </header>
      <Card className="synapse-unavailable">
        <span className="synapse-tile-icon"><Icon size={19} aria-hidden="true" /></span>
        <h2>Ainda não disponível no Synapse</h2>
        <p>Esta página ainda não está conectada aos dados do espaço de trabalho.</p>
        {page.legacy && (
          <Link href={page.legacy.href} prefetch={false} className="synapse-inline-action">
            {page.legacy.label} <ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        )}
      </Card>
    </div>
  )
}
