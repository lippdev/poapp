'use client'

export default function PageError({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="synapse-page-heading" role="alert">
        <h1>Não foi possível carregar a página</h1>
        <p>Tente novamente para continuar no Synapse.</p>
        <button className="synapse-button" type="button" onClick={reset}>Tentar novamente</button>
      </div>
    </main>
  )
}
