'use client'
import { useState } from 'react'
import * as Popover from '@radix-ui/react-popover'
import {
  format, startOfMonth, endOfMonth, eachDayOfInterval,
  isSameDay, isToday, addMonths, subMonths,
  startOfWeek, endOfWeek, isSameMonth, parseISO,
} from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react'
import { Button } from './button'
import { cn } from '@/lib/utils'

interface Props {
  value: string | null
  onChange: (iso: string | null) => void
  placeholder?: string
  dateOnly?: boolean
  ariaLabel?: string
  describedBy?: string
  className?: string
}

export function DateTimePicker({ value, onChange, dateOnly = false, placeholder = dateOnly ? 'Escolher data' : 'Escolher data e hora', ariaLabel, describedBy, className }: Props) {
  const parsed = value ? parseISO(value) : null

  const [open, setOpen] = useState(false)
  const [viewMonth, setViewMonth] = useState<Date>(new Date())
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [hour, setHour] = useState(0)
  const [minute, setMinute] = useState(0)

  // Reset internal state to current value each time popover opens
  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen)
    if (!nextOpen || open) return
    if (parsed) {
      const d = parsed
      setSelectedDate(d)
      setViewMonth(d)
      setHour(d.getHours())
      setMinute(d.getMinutes())
    } else {
      setSelectedDate(null)
      setViewMonth(new Date())
      setHour(0)
      setMinute(0)
    }
  }

  function confirm() {
    if (!selectedDate) { setOpen(false); return }
    if (dateOnly) {
      onChange(format(selectedDate, 'yyyy-MM-dd'))
      setOpen(false)
      return
    }
    const result = new Date(selectedDate)
    result.setHours(hour, minute, 0, 0)
    onChange(result.toISOString())
    setOpen(false)
  }

  function clear() {
    onChange(null)
    setOpen(false)
  }

  const monthStart = startOfMonth(viewMonth)
  const monthEnd = endOfMonth(viewMonth)
  const days = eachDayOfInterval({
    start: startOfWeek(monthStart),
    end: endOfWeek(monthEnd),
  })

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-describedby={describedBy}
          className={cn(
            'w-full flex items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--input)] px-3 py-2 text-sm transition',
            'focus:outline-none focus:ring-2 focus:ring-[var(--ring)]',
            'hover:border-[var(--ring)]',
            parsed ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]',
            className,
          )}
        >
          <CalendarDays size={14} aria-hidden className={cn("shrink-0 text-[var(--muted-foreground)]", dateOnly && "order-last")} />
          <span className="flex-1 text-left">
            {parsed ? format(parsed, dateOnly ? 'dd/MM/yyyy' : "d 'de' MMM 'de' yyyy, HH:mm", { locale: ptBR }) : placeholder}
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          align="start"
          className="z-[9999] w-[272px] rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl p-3 animate-in fade-in-0 zoom-in-95"
          onInteractOutside={() => setOpen(false)}
        >
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-2">
            <button
              type="button"
              aria-label="Mês anterior"
              onClick={() => setViewMonth(m => subMonths(m, 1))}
              className="p-1.5 rounded-md hover:bg-[var(--accent)] text-[var(--muted-foreground)] transition-colors"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="text-xs font-semibold text-[var(--foreground)]">
              {format(viewMonth, "MMMM 'de' yyyy", { locale: ptBR })}
            </span>
            <button
              type="button"
              aria-label="Próximo mês"
              onClick={() => setViewMonth(m => addMonths(m, 1))}
              className="p-1.5 rounded-md hover:bg-[var(--accent)] text-[var(--muted-foreground)] transition-colors"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Day-of-week headers */}
          <div className="grid grid-cols-7 mb-1">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => (
              <div key={d} className="text-center text-[10px] font-medium text-[var(--muted-foreground)] py-0.5">
                {d}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-y-0.5">
            {days.map(day => {
              const sel = selectedDate ? isSameDay(day, selectedDate) : false
              const inMonth = isSameMonth(day, viewMonth)
              const today = isToday(day)
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  aria-label={format(day, 'PPPP', { locale: ptBR })}
                  aria-pressed={sel}
                  onClick={() => setSelectedDate(day)}
                  className={cn(
                    'h-7 w-full rounded-md text-[11px] transition-colors',
                    sel
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold'
                      : today
                        ? 'border border-[var(--primary)] text-[var(--primary)] font-medium hover:bg-[var(--accent)]'
                        : inMonth
                          ? 'text-[var(--foreground)] hover:bg-[var(--accent)]'
                          : 'text-[var(--muted-foreground)] opacity-30 hover:bg-[var(--accent)]'
                  )}
                >
                  {format(day, 'd')}
                </button>
              )
            })}
          </div>

          {!dateOnly && (
            <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-[var(--border)]">
              <span className="text-[11px] text-[var(--muted-foreground)] w-8 shrink-0">Hora</span>
              <input
                type="number"
                aria-label="Horas"
                min={0}
                max={23}
                value={String(hour).padStart(2, '0')}
                onChange={e => {
                  const v = parseInt(e.target.value)
                  if (!isNaN(v)) setHour(Math.min(23, Math.max(0, v)))
                }}
                className="w-10 text-center text-sm rounded-md border border-[var(--border)] bg-[var(--input)] text-[var(--foreground)] py-1 focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
              />
              <span className="text-[var(--muted-foreground)] font-semibold text-sm">:</span>
              <input
                type="number"
                min={0}
                max={59}
                aria-label="Minutos"
                value={String(minute).padStart(2, '0')}
                onChange={e => {
                  const v = parseInt(e.target.value)
                  if (!isNaN(v)) setMinute(Math.min(59, Math.max(0, v)))
                }}
                className="w-10 text-center text-sm rounded-md border border-[var(--border)] bg-[var(--input)] text-[var(--foreground)] py-1 focus:outline-none focus:ring-1 focus:ring-[var(--ring)]"
              />
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between mt-3 pt-3 border-t border-[var(--border)]">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              onClick={clear}
            >
              Limpar
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              className="text-xs"
              onClick={confirm}
              disabled={!selectedDate}
            >
              Confirmar
            </Button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
