import { describe, expect, it } from 'vitest'
import { authErrorMessage, validateEmail, validatePassword } from './auth-validation'

describe('validação de autenticação em português', () => {
  it.each([
    ['', 'Digite seu e-mail.'],
    ['contato', 'Digite um e-mail válido.'],
    ['qa@demo.invalid', null],
  ])('valida o e-mail %j', (email, message) => expect(validateEmail(email)).toBe(message))

  it.each([
    ['Ab1!', 'A senha deve ter pelo menos 8 caracteres.'],
    ['PASSWORD1!', 'Inclua uma letra minúscula na senha.'],
    ['password1!', 'Inclua uma letra maiúscula na senha.'],
    ['Password!', 'Inclua um número na senha.'],
    ['Password1', 'Inclua um símbolo na senha.'],
    ['Password1!', null],
  ])('valida os requisitos da senha %j', (password, message) =>
    expect(validatePassword(password)).toBe(message),
  )

  it('traduz o código do provedor e não exibe mensagens desconhecidas', () => {
    const fallback = 'Não foi possível entrar. Tente novamente.'
    expect(authErrorMessage('invalid_credentials', fallback)).toBe('E-mail ou senha incorretos.')
    expect(authErrorMessage('unknown_error', fallback)).toBe(fallback)
    expect(authErrorMessage('toString', fallback)).toBe(fallback)
  })
})
