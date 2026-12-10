// Trips: their own budget, kept apart from the monthly stipend. An expense with `tripId` belongs to the trip.
import type { Expense, Trip } from './types'

export const TRIP_CATEGORY = 'trip'

export const TRIP_KINDS = [
  { id: 'flight', label: 'טיסות' },
  { id: 'stay', label: 'לינה' },
  { id: 'food', label: 'אוכל' },
  { id: 'fun', label: 'אטרקציות' },
  { id: 'transport', label: 'תחבורה' },
  { id: 'shopping', label: 'קניות' },
  { id: 'other', label: 'אחר' },
] as const

export const tripKindLabel = (id?: string) => TRIP_KINDS.find((k) => k.id === id)?.label ?? 'אחר'

// What counts in the monthly budget
export const isMonthly = (e: Expense) => !e.tripId

export const tripExpenses = (expenses: Expense[], tripId: string) => expenses.filter((e) => e.tripId === tripId)

export const netOf = (rows: Expense[]) => rows.reduce((s, e) => s + (e.refund ? -e.amount : e.amount), 0)

export function tripByKind(rows: Expense[]) {
  const m = new Map<string, number>()
  for (const e of rows) m.set(e.tripKind ?? 'other', (m.get(e.tripKind ?? 'other') ?? 0) + (e.refund ? -e.amount : e.amount))
  return TRIP_KINDS.map((k) => ({ ...k, amount: m.get(k.id) ?? 0 })).filter((k) => k.amount !== 0)
}

export const activeTrips = (trips: Trip[]) => trips.filter((t) => !t.archived)

// The trip she is on today, if its dates say so
export const tripOn = (trips: Trip[], day: string) =>
  activeTrips(trips).find((t) => t.from && t.from <= day && (!t.to || day <= t.to))

export function tripDates(t: Trip) {
  const short = (s: string) => `${Number(s.slice(8, 10))}.${Number(s.slice(5, 7))}`
  if (t.from && t.to) return `${short(t.from)}–${short(t.to)}`
  if (t.from) return `מ-${short(t.from)}`
  return ''
}
