import { useState } from 'react'
import { useStore, newId } from '../lib/store'
import { monthSummary, spentInCategory } from '../lib/derive'
import { MONTHS, formatDay, fromISO, monthKey, todayISO } from '../lib/dates'
import { TRIP_CATEGORY, TRIP_KINDS, activeTrips, netOf, tripByKind, tripDates, tripExpenses, tripKindLabel, tripOn } from '../lib/trips'
import { Bar, Fab, SelfTabs, Sheet, money } from '../components/ui'
import { WalletInbox, WalletSetup } from '../components/WalletCharges'
import { Icon } from '../components/Icon'
import type { Category, Expense, Trip } from '../lib/types'

export function Budget() {
  const { settings, setSettings, categories, setCategories, expenses, setExpenses, owed, setOwed, profile, trips } = useStore()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Category | 'total' | null>(null)
  const [tripOpen, setTripOpen] = useState<Trip | null>(null)
  const [editingExp, setEditingExp] = useState<Expense | null>(null)
  // 0 = this month, 1 = last month, …: every expense is kept, so any past month can be looked at
  const [back, setBack] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const today = todayISO()
  const shown = new Date(fromISO(today).getFullYear(), fromISO(today).getMonth() - back, 1)
  const month = monthKey(`${shown.getFullYear()}-${String(shown.getMonth() + 1).padStart(2, '0')}-01`)
  const firstMonth = expenses.reduce((m, e) => (e.date < m ? e.date : m), today).slice(0, 7)
  const b = monthSummary(expenses, settings.monthlyBudget, month, today, profile.savingGoal)
  const isNow = back === 0
  const planned = categories.reduce((s, c) => s + c.plan, 0)
  const tripName = (id?: string) => trips.find((t) => t.id === id)?.name ?? 'טיול'
  const catName = (id: string) => categories.find((c) => c.id === id)?.name ?? 'אחר'
  const labelOf = (e: { categoryId: string; tripId?: string }) => (e.tripId ? `✈ ${tripName(e.tripId)}` : catName(e.categoryId))
  const onTrips = b.thisMonth.filter((e) => e.tripId)
  const sorted = [...b.thisMonth].sort((a, z) => z.date.localeCompare(a.date))
  const recent = showAll ? sorted : sorted.slice(0, 8)
  const goMonth = (n: number) => { setBack(n); setShowAll(false) }

  const receive = (id: string) => {
    const o = owed.find((x) => x.id === id)
    if (!o) return
    setExpenses((xs) => [...xs, { id: newId(), amount: o.amount, categoryId: o.categoryId, note: `${o.who} החזיר/ה — ${o.what}`, date: today, refund: true,
      ...(o.tripId ? { tripId: o.tripId, tripKind: o.tripKind } : {}) }])
    setOwed((os) => os.filter((x) => x.id !== id))
  }

  return (
    <main className="screen">
      <SelfTabs active="budget" />

      <h1>תקציב</h1>
      <WalletInbox />

      <section className="card" style={{ gap: 10, padding: 16 }}>
        <div className="between">
          <span className="row" style={{ gap: 2 }}>
            <button className="icon-btn" style={{ border: 0, background: 'transparent', width: 32, height: 32 }} aria-label="החודש הקודם"
              disabled={month <= firstMonth} onClick={() => goMonth(back + 1)}><Icon name="chevronR" size={18} /></button>
            <span className="bold">{MONTHS[shown.getMonth()]} {shown.getFullYear()}</span>
            {!isNow && <button className="icon-btn" style={{ border: 0, background: 'transparent', width: 32, height: 32 }} aria-label="החודש הבא"
              onClick={() => goMonth(back - 1)}><Icon name="chevronL" size={18} /></button>}
          </span>
          {isNow
            ? <button className="chip" onClick={() => setEditing('total')}>מלגה: {money(settings.monthlyBudget)} <Icon name="edit" size={14} /></button>
            : <button className="text-btn small" onClick={() => goMonth(0)}>לחודש הנוכחי</button>}
        </div>
        <div className="row" style={{ alignItems: 'baseline' }}>
          <span className="big-num ltr" style={{ fontSize: 34 }}>{money(b.spent)}</span>
          <span className="muted">{isNow ? 'הוצאת עד עכשיו' : 'הוצאת בחודש הזה'}</span>
        </div>
        {b.refunds > 0 && <span className="small" style={{ color: 'var(--ok)' }}>כולל {money(b.refunds)} שקיבלת בחזרה</span>}
        <Bar pct={(b.spent / settings.monthlyBudget) * 100} color={b.spent > settings.monthlyBudget ? 'var(--danger)' : 'var(--ink)'} />
        <div className="between small muted">
          <span>{isNow ? 'נשאר' : b.remaining < 0 ? 'חרגת ב' : 'נשאר בסוף החודש'}: <b style={{ color: b.remaining < 0 ? 'var(--danger)' : 'var(--ok)' }}>{money(Math.abs(b.remaining))}</b></span>
          {isNow && <span>קצב יומי מומלץ{profile.savingGoal ? ' (אחרי חיסכון)' : ''}: <b style={{ color: 'var(--ink)' }}>{money(b.perDay)}</b></span>}
        </div>
      </section>

      <section className="col">
        <h2>לפי קטגוריה</h2>
        <div className="card" style={{ gap: 0, padding: '4px 16px' }}>
          {categories.map((c, i) => {
            const spent = spentInCategory(b.thisMonth, c.id)
            const pct = c.plan ? (spent / c.plan) * 100 : 0
            return (
              <button key={c.id} onClick={() => setEditing(c)} aria-label={`עריכת ${c.name}`}
                style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 6, padding: '10px 0', borderBottom: i < categories.length - 1 ? '1px solid #EEF1F6' : 'none' }}>
                <span className="between" style={{ fontSize: 14 }}>
                  <span style={{ fontWeight: 500 }}>{c.name}</span>
                  <span className="muted ltr">{money(spent)} / {money(c.plan)}</span>
                </span>
                <Bar pct={pct} color={pct >= 85 ? 'var(--warn)' : 'var(--primary)'} />
              </button>
            )
          })}
          {onTrips.length > 0 && (
            <div className="between" style={{ fontSize: 14, padding: '10px 0', borderTop: '1px solid #EEF1F6' }}>
              <span style={{ fontWeight: 500 }}>✈ טיולים</span>
              <span className="muted ltr">{money(onTrips.reduce((s, e) => s + (e.refund ? -e.amount : e.amount), 0))}</span>
            </div>
          )}
        </div>
        {isNow && <button className="btn light" onClick={() => setEditing({ id: '', name: '', plan: 0 })}>+ קטגוריה חדשה</button>}
        {isNow && <span className="muted small">
          {planned === settings.monthlyBudget ? 'כל המלגה מחולקת לקטגוריות'
            : planned < settings.monthlyBudget ? `לא מתוכנן עדיין: ${money(settings.monthlyBudget - planned)}`
            : `תכננת ${money(planned - settings.monthlyBudget)} יותר מהמלגה`}
        </span>}
      </section>

      <TripsSection onOpen={setTripOpen} />

      <section className="col" style={{ gap: 8 }}>
        <h2>חייבים לי</h2>
        {owed.length === 0 && <span className="muted small">אף אחד לא חייב לך כרגע</span>}
        {owed.map((o) => (
          <div key={o.id} className="card" style={{ flexDirection: 'row', alignItems: 'center', padding: '8px 8px 8px 14px', borderStyle: 'dashed' }}>
            <span className="col" style={{ gap: 0, flex: 1 }}>
              <span style={{ fontWeight: 500 }}>{o.who}</span>
              <span className="muted small">{o.what}</span>
            </span>
            <span className="bold ltr muted">{money(o.amount)}</span>
            <button className="btn" style={{ minHeight: 36, padding: '0 10px', fontSize: 13, background: 'var(--personal-bg)', color: 'var(--ok)' }} onClick={() => receive(o.id)}>קיבלתי</button>
          </div>
        ))}
      </section>

      <section className="col" style={{ gap: 8 }}>
        <h2>{isNow ? 'תנועות אחרונות' : `כל התנועות ב${MONTHS[shown.getMonth()]}`}</h2>
        {recent.length === 0 && <p className="empty">{isNow ? 'עוד לא הוספת הוצאות החודש' : 'אין הוצאות בחודש הזה'}</p>}
        {recent.map((e) => (
          <div key={e.id} className="card" style={{ flexDirection: 'row', alignItems: 'center', padding: '8px 14px' }}>
            <button className="col" aria-label={`עריכת ${e.note || labelOf(e)}`} onClick={() => setEditingExp(e)}
              style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 0, flex: 1 }}>
              <span>{e.note || labelOf(e)}</span>
              <span className="muted small">{formatDay(e.date)} · {e.refund ? 'החזר' : labelOf(e)}</span>
            </button>
            <span className="bold ltr" style={{ color: e.refund ? 'var(--ok)' : undefined }}>{e.refund ? '+' : '-'}{money(e.amount)}</span>
            <button className="icon-btn" style={{ border: 'none' }} aria-label="מחק"
              onClick={() => setExpenses((xs) => xs.filter((x) => x.id !== e.id))}><Icon name="trash" size={18} /></button>
          </div>
        ))}
        {sorted.length > recent.length && <button className="text-btn" onClick={() => setShowAll(true)}>עוד {sorted.length - recent.length} תנועות</button>}
      </section>

      <WalletSetup />

      <Fab label="הוצאה" onClick={() => setAdding(true)} />

      {adding && <AddSheet today={today} onClose={() => setAdding(false)} />}
      {tripOpen && <TripSheet trip={tripOpen} onClose={() => setTripOpen(null)} onEdit={(e) => { setTripOpen(null); setEditingExp(e) }} />}
      {editingExp && <AddSheet today={today} expense={editingExp} onClose={() => setEditingExp(null)} />}

      {editing === 'total' && (
        <Sheet title="מלגה חודשית" onClose={() => setEditing(null)}>
          <form className="col" style={{ gap: 14 }} onSubmit={(ev) => {
            ev.preventDefault()
            const v = Number(new FormData(ev.currentTarget).get('total'))
            if (v > 0) setSettings((s) => ({ ...s, monthlyBudget: v }))
            setEditing(null)
          }}>
            <label className="field">כמה נכנס בחודש? (מלגה + הכנסות נוספות, $)<input name="total" type="number" inputMode="decimal" defaultValue={settings.monthlyBudget} required /></label>
            <button className="btn block" type="submit">שמור</button>
          </form>
        </Sheet>
      )}

      {editing && editing !== 'total' && (
        <Sheet title={editing.id ? 'עריכת קטגוריה' : 'קטגוריה חדשה'} onClose={() => setEditing(null)}>
          <form className="col" style={{ gap: 14 }} onSubmit={(ev) => {
            ev.preventDefault()
            const f = new FormData(ev.currentTarget)
            const next = { id: editing.id || newId(), name: String(f.get('name')), plan: Number(f.get('plan')) || 0 }
            setCategories((cs) => (editing.id ? cs.map((c) => (c.id === editing.id ? next : c)) : [...cs, next]))
            setEditing(null)
          }}>
            <label className="field">שם<input name="name" defaultValue={editing.name} required /></label>
            <label className="field">תקציב חודשי ($)<input name="plan" type="number" inputMode="decimal" defaultValue={editing.plan || ''} required /></label>
            <button className="btn block" type="submit">שמור</button>
            {editing.id && (
              <button type="button" className="btn danger block" onClick={() => {
                setCategories((cs) => cs.filter((c) => c.id !== editing.id))
                setEditing(null)
              }}>מחק קטגוריה</button>
            )}
          </form>
        </Sheet>
      )}
    </main>
  )
}

// One sheet for both: a new expense (optionally someone owes part of it) or money that came back.
// With `expense` it edits one already saved (any month): amount, what, date, category, or moving it into a trip.
function AddSheet({ today, onClose, expense }: { today: string; onClose: () => void; expense?: Expense }) {
  const { categories, setExpenses, owed, setOwed, trips } = useStore()
  // an old expense can go into any trip, also one that is over
  const active = expense ? trips.filter((t) => !t.archived || t.id === expense.tripId) : activeTrips(trips)
  // on a trip's days, a new expense goes to the trip unless she switches it
  const [dest, setDest] = useState(() => (expense ? expense.tripId ?? '' : tripOn(trips, today)?.id ?? ''))
  const [kind, setKind] = useState(expense?.tripKind ?? 'food')
  const [refund, setRefund] = useState(!!expense?.refund)
  const [amount, setAmount] = useState(expense ? String(expense.amount) : '')
  const [split, setSplit] = useState(false)
  const [share, setShare] = useState<'half' | 'third' | 'custom'>('half')
  const [fromOwed, setFromOwed] = useState<string | null>(null)
  const value = Number(amount) || 0
  const shareValue = share === 'half' ? value / 2 : share === 'third' ? value / 3 : 0

  return (
    <Sheet title={expense ? (refund ? 'עריכת החזר' : 'עריכת הוצאה') : refund ? 'קיבלתי כסף בחזרה' : 'הוצאה חדשה'} onClose={onClose}>
      <form className="col" style={{ gap: 14 }} onSubmit={(ev) => {
        ev.preventDefault()
        const f = new FormData(ev.currentTarget)
        if (!value) return
        const categoryId = dest ? TRIP_CATEGORY : String(f.get('cat'))
        const trip = dest ? { tripId: dest, tripKind: kind } : {}
        const note = String(f.get('note') || '')
        const date = String(f.get('date'))
        // editing keeps the expense's id (an Apple Pay one stays protected from being added twice)
        if (expense) setExpenses((xs) => xs.map((x) => (x.id !== expense.id ? x
          : { ...x, amount: value, categoryId, note, date, refund: refund || undefined, tripId: dest || undefined, tripKind: dest ? kind : undefined })))
        else setExpenses((xs) => [...xs, { id: newId(), amount: value, categoryId, note, date, refund: refund || undefined, ...trip }])
        if (refund && fromOwed) setOwed((os) => os.filter((o) => o.id !== fromOwed))
        if (!refund && split) {
          const who = String(f.get('who') || '').trim() || 'מישהו'
          const part = share === 'custom' ? Number(f.get('custom')) || 0 : Math.round(shareValue * 100) / 100
          const what = note || (dest ? tripKindLabel(kind) : categories.find((c) => c.id === categoryId)?.name) || ''
          if (part > 0) setOwed((os) => [...os, { id: newId(), who, what, amount: part, categoryId, date, ...trip }])
        }
        onClose()
      }}>
        <label className="field" style={{ alignItems: 'center' }}>{refund ? 'כמה קיבלת? ($)' : 'כמה הוצאת? ($)'}
          <input name="amount" type="number" inputMode="decimal" step="0.01" min="0" required autoFocus value={amount}
            onChange={(e) => setAmount(e.target.value)}
            style={{ textAlign: 'center', fontSize: 30, fontWeight: 800, color: refund ? 'var(--ok)' : undefined, width: '100%' }} />
        </label>
        {active.length > 0 && (
          <div className="segmented" role="radiogroup" aria-label="לאיזה תקציב">
            <button type="button" role="radio" aria-checked={!dest} className={!dest ? 'on' : ''} onClick={() => setDest('')}>תקציב חודשי</button>
            {active.map((t) => (
              <button type="button" role="radio" key={t.id} aria-checked={dest === t.id} className={dest === t.id ? 'on' : ''} onClick={() => setDest(t.id)}>✈ {t.name}</button>
            ))}
          </div>
        )}
        {dest ? (
          <div className="chips" style={{ gap: 6 }} role="radiogroup" aria-label="על מה בטיול">
            {TRIP_KINDS.map((k) => (
              <button type="button" key={k.id} role="radio" aria-checked={kind === k.id} className={`chip small ${kind === k.id ? 'on' : ''}`} onClick={() => setKind(k.id)}>{k.label}</button>
            ))}
          </div>
        ) : (
          <label className="field">{refund ? 'לקזז מקטגוריה' : 'קטגוריה'}
            <select name="cat" defaultValue={fromOwed ? owed.find((o) => o.id === fromOwed)?.categoryId : expense && !expense.tripId ? expense.categoryId : undefined}
              key={fromOwed ?? 'none'}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </label>
        )}
        <label className="field">{refund ? 'ממי ועל מה?' : 'על מה?'}
          <input name="note" defaultValue={expense?.note} placeholder={refund ? 'למשל: נועה החזירה על הפיצה' : 'למשל: פיצה עם נועה'} />
        </label>
        <label className="field">תאריך<input name="date" type="date" defaultValue={expense?.date ?? today} required /></label>

        {/* also when editing: a charge that came in by itself can still be split with someone */}
        {!refund && (
          <div className="card" style={{ background: split ? 'var(--ground)' : undefined, gap: 10 }}>
            <button type="button" role="switch" aria-checked={split} onClick={() => setSplit(!split)}
              style={{ all: 'unset', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span className="col" style={{ gap: 0, flex: 1 }}>
                <span className="bold">מישהו חייב לי חלק מזה?</span>
                <span className="muted small">לא חובה · יופיע ב"חייבים לי" עד שיחזירו</span>
              </span>
              <span style={{ width: 46, height: 28, borderRadius: 14, position: 'relative', flexShrink: 0, background: split ? 'var(--ok)' : '#C3CAD6' }}>
                <span style={{ position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, background: '#fff', insetInlineStart: split ? 21 : 3 }} />
              </span>
            </button>
            {split && (
              <>
                <input name="who" placeholder="מי? (למשל: נועה)" aria-label="מי חייב"
                  style={{ minHeight: 42, border: '1px solid var(--border)', borderRadius: 10, padding: '0 12px', fontSize: 16 }} />
                <div className="grid3" style={{ gap: 6 }}>
                  {([['half', `חצי${value ? ' · ' + money(value / 2) : ''}`], ['third', `שליש${value ? ' · ' + money(value / 3) : ''}`], ['custom', 'סכום אחר']] as const).map(([k, l]) => (
                    <button type="button" key={k} className={`chip ${share === k ? 'on' : ''}`} style={{ justifyContent: 'center', padding: '0 6px' }}
                      aria-pressed={share === k} onClick={() => setShare(k)}>{l}</button>
                  ))}
                </div>
                {share === 'custom' && <input name="custom" type="number" inputMode="decimal" step="0.01" placeholder="כמה חייבים לך? ($)" aria-label="סכום שחייבים לך"
                  style={{ minHeight: 42, border: '1px solid var(--border)', borderRadius: 10, padding: '0 12px', fontSize: 16 }} />}
              </>
            )}
          </div>
        )}

        {refund && !expense && owed.length > 0 && (
          <div className="col" style={{ gap: 6 }}>
            <span className="small bold muted">מתוך "חייבים לי" (לא חובה)</span>
            {owed.map((o) => (
              <button type="button" key={o.id} aria-pressed={fromOwed === o.id}
                onClick={() => {
                  const on = fromOwed !== o.id
                  setFromOwed(on ? o.id : null)
                  if (on) { setAmount(String(o.amount)); setDest(o.tripId && active.some((t) => t.id === o.tripId) ? o.tripId : ''); if (o.tripKind) setKind(o.tripKind) }
                }}
                className="card" style={{ flexDirection: 'row', alignItems: 'center', padding: '10px 12px', textAlign: 'start', ...(fromOwed === o.id ? { background: 'var(--personal-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' } : {}) }}>
                <span style={{ flex: 1 }}>{o.who} · {o.what}</span>
                <span className="bold ltr">{money(o.amount)}</span>
              </button>
            ))}
          </div>
        )}

        <button type="button" onClick={() => { setRefund(!refund); setFromOwed(null) }}
          style={{ all: 'unset', cursor: 'pointer', alignSelf: 'center', minHeight: 36, display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, color: 'var(--ok)' }}>
          <Icon name="undo" size={16} /> {refund ? 'זו בעצם הוצאה' : 'זה כסף שקיבלתי בחזרה? (החזר)'}
        </button>
        <button className="btn block" type="submit" style={{ minHeight: 52, background: refund ? 'var(--ok)' : undefined }}>{expense ? 'שמירת השינויים' : refund ? 'שמור החזר' : 'שמור הוצאה'}</button>
        {expense && (
          <button type="button" className="btn danger block" onClick={() => { setExpenses((xs) => xs.filter((x) => x.id !== expense.id)); onClose() }}>מחיקת ההוצאה</button>
        )}
      </form>
    </Sheet>
  )
}

// Trips: each with its own budget, outside the monthly stipend
function TripsSection({ onOpen }: { onOpen: (t: Trip) => void }) {
  const { trips, expenses } = useStore()
  const [showOld, setShowOld] = useState(false)
  const list = showOld ? trips : activeTrips(trips)
  const old = trips.length - activeTrips(trips).length
  return (
    <section className="col" style={{ gap: 8 }}>
      <div className="section-head"><h2>טיולים</h2>{old > 0 && <button className="text-btn small" onClick={() => setShowOld(!showOld)}>{showOld ? 'רק פעילים' : `טיולים קודמים (${old})`}</button>}</div>
      {list.map((t) => {
        const spent = netOf(tripExpenses(expenses, t.id))
        return (
          <button key={t.id} className="card link-card" onClick={() => onOpen(t)} style={{ gap: 8, border: 0, font: 'inherit', textAlign: 'start', color: 'inherit', opacity: t.archived ? 0.6 : 1 }}>
            <span className="between">
              <span className="bold" style={{ fontSize: 17 }}>✈ {t.name}</span>
              <span className="small muted">{tripDates(t)}</span>
            </span>
            <span className="between" style={{ alignItems: 'baseline' }}>
              <span className="big-num ltr" style={{ fontSize: 24 }}>{money(spent)}</span>
              {t.budget ? <span className="muted small">מתוך <span className="ltr">{money(t.budget)}</span></span> : <span className="muted small">בלי תקציב קבוע</span>}
            </span>
            {t.budget ? <Bar pct={(spent / t.budget) * 100} color={spent > t.budget ? 'var(--danger)' : undefined} /> : null}
          </button>
        )
      })}
      <button className="btn light" onClick={() => onOpen({ id: '', name: '' })}>+ טיול חדש</button>
      <span className="muted small">הוצאות הטיול נספרות גם בתקציב החודשי, ומופיעות שם בשורה "✈ טיולים". מוסיפים אותן מ"+ הוצאה".</span>
    </section>
  )
}

function TripSheet({ trip, onClose, onEdit }: { trip: Trip; onClose: () => void; onEdit: (e: Expense) => void }) {
  const { trips, setTrips, expenses, setExpenses } = useStore()
  const [edit, setEdit] = useState(!trip.id)
  const current = trips.find((t) => t.id === trip.id) ?? trip
  const rows = tripExpenses(expenses, trip.id).sort((a, z) => z.date.localeCompare(a.date))
  const spent = netOf(rows)
  if (edit) {
    return (
      <Sheet title={trip.id ? 'עריכת טיול' : 'טיול חדש'} onClose={onClose}>
        <form className="col" style={{ gap: 14 }} onSubmit={(ev) => {
          ev.preventDefault()
          const f = new FormData(ev.currentTarget)
          const next: Trip = { ...current, id: current.id || newId(), name: String(f.get('name')).trim(),
            budget: Number(f.get('budget')) || undefined, from: String(f.get('from') || '') || undefined, to: String(f.get('to') || '') || undefined }
          setTrips((ts) => (current.id ? ts.map((t) => (t.id === current.id ? next : t)) : [...ts, next]))
          if (current.id) setEdit(false)
          else onClose()
        }}>
          <label className="field">לאן?<input name="name" defaultValue={current.name} placeholder="למשל: מקסיקו" required /></label>
          <label className="field">תקציב לטיול ($, לא חובה)<input name="budget" type="number" inputMode="decimal" defaultValue={current.budget || ''} /></label>
          <div className="grid2" style={{ gap: 10, display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <label className="field">מתאריך<input name="from" type="date" defaultValue={current.from} /></label>
            <label className="field">עד<input name="to" type="date" defaultValue={current.to} /></label>
          </div>
          <span className="muted small">בימים של הטיול, הוצאה חדשה תיכנס אליו מעצמה (אפשר להחליף).</span>
          <button className="btn block" type="submit">שמור</button>
        </form>
      </Sheet>
    )
  }
  return (
    <Sheet title={`✈ ${current.name}`} onClose={onClose}>
      <div className="col" style={{ gap: 14 }}>
        <div className="col" style={{ gap: 6 }}>
          <span className="row" style={{ alignItems: 'baseline', gap: 8 }}>
            <span className="big-num ltr" style={{ fontSize: 30 }}>{money(spent)}</span>
            <span className="muted">{current.budget ? <>מתוך <span className="ltr">{money(current.budget)}</span></> : 'עד עכשיו'}</span>
          </span>
          {current.budget ? <Bar pct={(spent / current.budget) * 100} color={spent > current.budget ? 'var(--danger)' : undefined} /> : null}
          {current.budget ? <span className="small muted">{spent <= current.budget ? `נשארו ${money(current.budget - spent)}` : `חרגת ב-${money(spent - current.budget)}`}</span> : null}
        </div>
        {tripByKind(rows).length > 0 && (
          <div className="group">
            {tripByKind(rows).map((k) => (
              <div key={k.id} className="group-row between"><span>{k.label}</span><span className="ltr bold">{money(k.amount)}</span></div>
            ))}
          </div>
        )}
        <div className="col" style={{ gap: 6 }}>
          <span className="section-label">הוצאות</span>
          {rows.length === 0 && <span className="muted small">עוד אין. מוסיפים מ"+ הוצאה", או לוחצים על הוצאה קיימת ברשימת התנועות ומעבירים אותה לטיול.</span>}
          {rows.map((e) => (
            <div key={e.id} className="card" style={{ flexDirection: 'row', alignItems: 'center', padding: '8px 14px' }}>
              <button aria-label={`עריכת ${e.note || tripKindLabel(e.tripKind)}`} onClick={() => onEdit(e)}
                style={{ all: 'unset', cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 0, flex: 1 }}>
                <span>{e.note || tripKindLabel(e.tripKind)}</span>
                <span className="muted small">{formatDay(e.date)} · {e.refund ? 'החזר' : tripKindLabel(e.tripKind)}</span>
              </button>
              <span className="bold ltr" style={{ color: e.refund ? 'var(--ok)' : undefined }}>{e.refund ? '+' : '-'}{money(e.amount)}</span>
              <button className="icon-btn" style={{ border: 'none' }} aria-label="מחק" onClick={() => setExpenses((xs) => xs.filter((x) => x.id !== e.id))}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
        <div className="row" style={{ gap: 8, justifyContent: 'center' }}>
          <button className="chip" onClick={() => setEdit(true)}>עריכת פרטים</button>
          <button className="chip" onClick={() => { setTrips((ts) => ts.map((t) => (t.id === current.id ? { ...t, archived: !t.archived } : t))); onClose() }}>
            {current.archived ? 'להחזיר לטיולים פעילים' : 'הטיול נגמר'}
          </button>
        </div>
      </div>
    </Sheet>
  )
}
