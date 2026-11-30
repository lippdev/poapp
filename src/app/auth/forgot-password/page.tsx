'use client'
import { useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { validateEmail } from '@/lib/auth-validation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SynapseLogo } from '@/components/brand/SynapseLogo'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    // noValidate on the form hands validation to us so the error shows in our own
    // styled box instead of the browser's inconsistent native tooltip.
    const emailError = validateEmail(email)
    if (emailError) { setError(emailError); return }
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password`,
    })
    // Always show the same success state regardless of outcome — never reveal
    // whether an email address has an account (avoids account enumeration).
    if (error) console.error('resetPasswordForEmail:', error)
    setSuccess(true)
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8 gap-2">
          <SynapseLogo size={38} />
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-xl p-6">
          {success ? (
            <div className="text-center py-4">
              <div className="text-4xl mb-3">✉️</div>
              <h2 className="text-lg font-semibold mb-2">Confira seu e-mail</h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                Se houver uma conta para <strong>{email}</strong>, enviaremos um link para redefinir a senha.
              </p>
              <Link href="/auth/login" className="block mt-4 text-[var(--primary)] underline underline-offset-2 text-sm">
                Voltar para o login
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-lg font-semibold mb-1">Redefinir senha</h1>
              <p className="text-sm text-[var(--muted-foreground)] mb-4">
                Informe seu e-mail para receber um link de redefinição de senha.
              </p>
              <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3">
                <Input
                  id="email"
                  name="email"
                  type="email"
                  aria-label="E-mail" placeholder="E-mail"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
                {error && <p role="alert" className="text-[var(--destructive)] text-sm bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">{error}</p>}
                <Button type="submit" disabled={loading} className="w-full mt-1">
                  {loading ? 'Enviando…' : 'Enviar link de redefinição'}
                </Button>
              </form>
              <p className="text-center text-sm text-[var(--muted-foreground)] mt-4">
                <Link href="/auth/login" className="text-[var(--primary)] underline underline-offset-2">
                  Voltar para o login
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
