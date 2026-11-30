'use client'
import { useState } from 'react'
import Link from 'next/link'
import { Eye, EyeOff } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { authErrorMessage, validateEmail, validatePassword } from '@/lib/auth-validation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SynapseLogo } from '@/components/brand/SynapseLogo'

export default function RegisterPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    // noValidate on the form hands validation to us so the error shows in our own
    // styled box instead of the browser's inconsistent native tooltip.
    const emailError = validateEmail(email)
    if (emailError) { setError(emailError); return }
    const passwordError = validatePassword(password)
    if (passwordError) { setError(passwordError); return }
    setLoading(true)
    const supabase = createClient()
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    })
    if (error) {
      setError(authErrorMessage(error.code, 'Não foi possível criar a conta. Tente novamente.'))
      setLoading(false)
    } else {
      setSuccess(true)
    }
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
                Enviamos um link de confirmação para <strong>{email}</strong>
              </p>
              <Link href="/auth/login" className="block mt-4 text-[var(--primary)] underline underline-offset-2 text-sm">
                Voltar para o login
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-lg font-semibold mb-4">Criar conta</h1>
              <form onSubmit={handleRegister} noValidate className="flex flex-col gap-3">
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
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    aria-label="Senha" placeholder="Senha (mínimo de 8 caracteres)"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    className="absolute right-0.5 top-1/2 -translate-y-1/2 p-2.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors"
                    aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <p className="text-xs text-[var(--muted-foreground)] -mt-1">
                  Use letras maiúsculas e minúsculas, um número e um símbolo.
                </p>
                {error && <p role="alert" className="text-[var(--destructive)] text-sm bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">{error}</p>}
                <Button type="submit" disabled={loading} className="w-full mt-1">
                  {loading ? 'Criando…' : 'Criar conta'}
                </Button>
              </form>
              <p className="text-center text-sm text-[var(--muted-foreground)] mt-4">
                Já tem conta?{' '}
                <Link href="/auth/login" className="text-[var(--primary)] underline underline-offset-2">
                  Entrar
                </Link>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
