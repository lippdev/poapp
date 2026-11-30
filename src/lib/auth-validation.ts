const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateEmail(email: string): string | null {
  if (!email.trim()) return 'Digite seu e-mail.'
  if (!EMAIL_PATTERN.test(email)) return 'Digite um e-mail válido.'
  return null
}

// Mirrors the Supabase project's password policy (Authentication > Policies):
// min 8 chars, lowercase, uppercase, digit, and symbol.
export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'A senha deve ter pelo menos 8 caracteres.'
  if (!/[a-z]/.test(password)) return 'Inclua uma letra minúscula na senha.'
  if (!/[A-Z]/.test(password)) return 'Inclua uma letra maiúscula na senha.'
  if (!/[0-9]/.test(password)) return 'Inclua um número na senha.'
  if (!/[^A-Za-z0-9]/.test(password)) return 'Inclua um símbolo na senha.'
  return null
}

export function authErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case 'invalid_credentials': return 'E-mail ou senha incorretos.'
    case 'email_not_confirmed': return 'Confirme seu e-mail antes de entrar.'
    case 'email_exists':
    case 'user_already_exists': return 'Já existe uma conta com este e-mail.'
    case 'same_password': return 'Escolha uma senha diferente da atual.'
    case 'weak_password': return 'Essa senha é muito fraca. Escolha uma senha mais forte.'
    case 'email_address_invalid': return 'Digite um e-mail válido.'
    case 'session_not_found':
    case 'session_expired': return 'Sua sessão expirou. Solicite um novo link.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
    default: return fallback
  }
}
