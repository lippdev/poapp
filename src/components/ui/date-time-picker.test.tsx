// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { DateTimePicker } from './date-time-picker'

it('shows the selected local date in Portuguese and round-trips an evening time', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const onChange = vi.fn()
  const selected = new Date(2026, 10, 30, 19, 45).toISOString()
  const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const priorActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true
  try {
    await act(() => root.render(<DateTimePicker value={selected} onChange={onChange} />))
    const trigger = container.querySelector('button')!
    expect(trigger.textContent).toBe('30 de nov de 2026, 19:45')
    await act(() => trigger.click())
    expect(document.body.textContent).toContain('novembro de 2026')
    expect(document.querySelector<HTMLInputElement>('input[aria-label="Horas"]')?.value).toBe('19')
    expect(document.querySelector('button[aria-label="Próximo mês"]')).not.toBeNull()
    const confirm = [...document.querySelectorAll('button')].find(button => button.textContent === 'Confirmar')!
    await act(() => confirm.click())
    expect(onChange).toHaveBeenCalledExactlyOnceWith(selected)
  } finally {
    await act(() => root.unmount())
    container.remove()
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = priorActEnvironment
  }
})

it('displays a graph filter in day-month-year order without changing its ISO date', async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const onChange = vi.fn()
  const actEnvironment = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const priorActEnvironment = actEnvironment.IS_REACT_ACT_ENVIRONMENT
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true
  try {
    await act(() => root.render(<DateTimePicker dateOnly value="2026-11-30" onChange={onChange} />))
    const trigger = container.querySelector('button')!
    expect(trigger.textContent).toBe('30/11/2026')
    await act(() => trigger.click())
    expect(document.querySelector('input[aria-label="Horas"]')).toBeNull()
    const confirm = [...document.querySelectorAll('button')].find(button => button.textContent === 'Confirmar')!
    await act(() => confirm.click())
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2026-11-30')
  } finally {
    await act(() => root.unmount())
    container.remove()
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = priorActEnvironment
  }
})
