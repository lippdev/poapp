import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="synapse-page-heading">
        <h1>Página não encontrada</h1>
        <p>Este endereço não corresponde a uma página do Synapse.</p>
        <Link className="synapse-inline-action" href="/workspace">Voltar à visão geral</Link>
      </div>
    </main>
  )
}
