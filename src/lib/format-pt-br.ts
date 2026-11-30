export const UI_LOCALE = 'pt-BR'

const numberFormat = new Intl.NumberFormat(UI_LOCALE)
const utcDate = new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: 'medium', timeZone: 'UTC' })
const utcDateTime = new Intl.DateTimeFormat(UI_LOCALE, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })

export function formatCount(count: number, singular: string, plural: string) {
  return `${numberFormat.format(count)} ${count === 1 ? singular : plural}`
}

export function formatUtcDate(value: string, includeTime = false) {
  const time = Date.parse(value)
  return Number.isFinite(time) ? (includeTime ? utcDateTime : utcDate).format(time) : ''
}

export function formatMappedDate(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatUtcDate(value) || value
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
    const formatted = formatUtcDate(value, true)
    if (formatted) return `${formatted} UTC`
  }
  return value
}
