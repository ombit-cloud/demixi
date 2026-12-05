// Local date (not UTC), so 'today' matches the phone's calendar in India.
export const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function daysUntil(date: string): number | null {
  if (!date) return null
  const ms = new Date(date + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime()
  return Math.round(ms / 86400000)
}

export function niceDate(date: string) {
  if (!date) return ''
  return new Date(date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
}
