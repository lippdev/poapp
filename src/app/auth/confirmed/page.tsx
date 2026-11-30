'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { SynapseLogo } from '@/components/brand/SynapseLogo'

export default function EmailConfirmedPage() {
  // The callback route only gets here after verifying a valid signup token and
  // establishing a session, but a stale/already-used/expired link would fail that
  // verification and land here anyway with no session — check explicitly so that case
  // shows a real message instead of a false "success" screen. Same pattern as
  // reset-password's sessionReady check.
  const [sessionReady, setSessionReady] = useState<boolean | null>(null)

  useEffect(() => {
    createClient().auth.getUser().then(({ data }) => setSessionReady(!!data.user))
  }, [])

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8 gap-2">
          <SynapseLogo size={38} />
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-6">
          {sessionReady === false ? (
            <div className="text-center py-4">
              <div className="text-4xl mb-3">⚠️</div>
              <h2 className="text-lg font-semibold mb-2">Link inválido ou expirado</h2>
              <p className="text-sm text-[var(--muted-foreground)] mb-4">
                O link de confirmação não é mais válido. Cadastre-se novamente ou entre se já tem uma conta.
              </p>
              <Link href="/auth/login" className="text-[var(--primary)] underline underline-offset-2 text-sm">
                Voltar para o login
              </Link>
            </div>
          ) : sessionReady === null ? (
            <div className="text-center py-4">
              <p className="text-sm text-[var(--muted-foreground)]">Confirmando…</p>
            </div>
          ) : (
            <div className="text-center py-4">
              <div className="text-4xl mb-3">✅</div>
              <h2 className="text-lg font-semibold mb-2">E-mail confirmado!</h2>
              <p className="text-sm text-[var(--muted-foreground)] mb-4">
                Sua conta está pronta para uso.
              </p>
              <Link href="/workspace" className="text-[var(--primary)] underline underline-offset-2 text-sm">
                Ir para o espaço de trabalho
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
