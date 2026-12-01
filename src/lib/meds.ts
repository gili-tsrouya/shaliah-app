// Daily medicines: a short list she ticks once a day. Kept on the phone only (and in her private account backup).
import { addDays } from './dates'

export interface Medicine { id: string; name: string }

export const DEFAULT_MEDS: Medicine[] = [
  { id: 'med_pill', name: 'גלולה' },
  { id: 'med_vitc', name: 'ויטמין C' },
  { id: 'med_hair', name: 'ויטמינים לשיער' },
]

// day (YYYY-MM-DD) → ids of the medicines taken that day
export type MedsLog = Record<string, string[]>

export const takenOn = (log: MedsLog, day: string) => new Set(log[day] ?? [])

export const allTaken = (meds: Medicine[], log: MedsLog, day: string) => {
  const taken = takenOn(log, day)
  return meds.length > 0 && meds.every((m) => taken.has(m.id))
}

// Ticks or unticks one medicine for the day; keeps about two months of history
export function toggleTaken(log: MedsLog, day: string, id: string): MedsLog {
  const taken = takenOn(log, day)
  if (taken.has(id)) taken.delete(id)
  else taken.add(id)
  const cutoff = addDays(day, -62)
  const next: MedsLog = {}
  for (const [d, ids] of Object.entries(log)) if (d >= cutoff && d !== day) next[d] = ids
  if (taken.size) next[day] = [...taken]
  return next
}

export const newMedId = () => 'med_' + Math.random().toString(36).slice(2, 9)
