// These are civil days, not timestamps. Reject normalization such as Feb 30 → Mar 1.
export function isCalendarDay(v: unknown): v is string {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || v.startsWith('0000')) return false
  const day = new Date(v)
  return Number.isFinite(+day) && day.toISOString().slice(0, 10) === v
}

// The latest civil day anywhere at this UTC instant is the date in UTC+14.
export function maxCalendarDay(createdAt: string): string {
  if (createdAt.startsWith('9999-12-31')) return '9999-12-31'
  return new Date(Date.parse(createdAt) + 14 * 60 * 60 * 1000).toISOString().slice(0, 10)
}
