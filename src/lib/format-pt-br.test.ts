import { describe, expect, it } from 'vitest'
import { formatCount, formatMappedDate, formatUtcDate } from './format-pt-br'

describe('formatação da interface', () => {
  it.each([[0, '0 registros'], [1, '1 registro'], [1000, '1.000 registros']])(
    'formata a contagem %s',
    (count, expected) => expect(formatCount(count, 'registro', 'registros')).toBe(expected),
  )

  it('preserva o dia UTC e usa o relógio de 24 horas', () => {
    expect(formatUtcDate('2026-03-01T00:12:00Z')).toMatch(/^1 de mar\. de 2026$/)
    expect(formatUtcDate('2026-03-01T22:12:00Z', true)).toMatch(/22:12$/)
    expect(formatUtcDate('invalid')).toBe('')
  })

  it('formata datas mapeadas sem modificar textos da fonte', () => {
    expect(formatMappedDate('2026-03-01')).toBe(formatUtcDate('2026-03-01'))
    expect(formatMappedDate('2026-03-01T22:12:00Z')).toMatch(/22:12 UTC$/)
    expect(formatMappedDate('After the March release')).toBe('After the March release')
  })
})
