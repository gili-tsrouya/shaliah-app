import { useCallback, useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { maybeSignedIn } from '../lib/cloud'
import { formatDay } from '../lib/dates'
import { chargeExpense, keyStatus, listCharges, merchantKey, newKey, resolveCharges, revokeKey, shortcutUrl, suggestCategory, type WalletCharge } from '../lib/wallet'
import { Icon } from './Icon'
import { TRIP_CATEGORY, activeTrips, tripOn } from '../lib/trips'

const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })

// New Apple Pay charges waiting to be booked into the budget
export function WalletInbox() {
  const { categories, setExpenses, merchantCategories, setMerchantCategories, trips } = useStore()
  const [charges, setCharges] = useState<WalletCharge[]>([])
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [error, setError] = useState('')

  // Load on opening the screen and again whenever she comes back to the app (it may have stayed open in the background)
  useEffect(() => {
    const load = () => {
      if (!maybeSignedIn() || !navigator.onLine || document.visibilityState !== 'visible') return
      listCharges().then(setCharges).catch(() => {})
    }
    load()
    document.addEventListener('visibilitychange', load)
    window.addEventListener('online', load)
    return () => {
      document.removeEventListener('visibilitychange', load)
      window.removeEventListener('online', load)
    }
  }, [])

  // a category id, or "trip:<id>" for a trip; a charge made during a trip goes to the trip by default
  const categoryOf = (c: WalletCharge) => {
    if (picked[c.id]) return picked[c.id]
    const trip = tripOn(trips, c.charged_at.slice(0, 10))
    return trip ? `trip:${trip.id}` : suggestCategory(c.merchant, merchantCategories, categories)
  }
  const toExpense = (c: WalletCharge) => {
    const choice = categoryOf(c)
    if (!choice.startsWith('trip:')) return chargeExpense(c, choice)
    return { ...chargeExpense(c, TRIP_CATEGORY), tripId: choice.slice(5), tripKind: 'other' }
  }

  const book = useCallback(async (list: WalletCharge[], add: boolean) => {
    setError('')
    if (add) {
      const expenses = list.map(toExpense)
      setExpenses((xs) => [...xs, ...expenses.filter((e) => !xs.some((x) => x.id === e.id))])
      setMerchantCategories((m) => ({ ...m, ...Object.fromEntries(list.filter((c) => c.merchant && !categoryOf(c).startsWith('trip:')).map((c) => [merchantKey(c.merchant), categoryOf(c)])) }))
    }
    // Off the server only after it is in the budget; if this fails it is offered again, and cannot be added twice
    try {
      await resolveCharges(list.map((c) => c.id))
      setCharges((cs) => cs.filter((c) => !list.includes(c)))
    } catch {
      setError(add ? 'נוסף לתקציב, אבל לא הצלחתי לעדכן את החשבון. זה לא יתווסף פעמיים.' : 'לא הצלחתי לדלג. נסי שוב.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picked, merchantCategories, categories, trips])

  if (!charges.length) return null
  return (
    <section className="col" style={{ gap: 6 }}>
      <div className="section-head" style={{ padding: '0 4px' }}>
        <h2>חיובים חדשים מ-Apple Pay</h2>
        {charges.length > 1 && <button className="text-btn" onClick={() => book(charges, true)}>להוסיף הכל</button>}
      </div>
      <div className="group">
        {charges.map((c) => (
          <div key={c.id} className="group-row" style={{ flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
            <span className="col" style={{ gap: 0, flex: 1, minWidth: 140 }}>
              <span className="bold">{c.merchant || 'Apple Pay'}</span>
              <span className="small muted">{formatDay(c.charged_at.slice(0, 10))}{c.card ? ` · ${c.card}` : ''}</span>
            </span>
            <span className="bold ltr" style={{ color: c.refund ? 'var(--ok)' : undefined }}>{c.refund ? '+' : '-'}{usd(c.amount)}</span>
            <div className="row" style={{ gap: 6, width: '100%' }}>
              <label className="sr-only" htmlFor={`cat-${c.id}`}>קטגוריה</label>
              <select id={`cat-${c.id}`} value={categoryOf(c)} onChange={(e) => setPicked((p) => ({ ...p, [c.id]: e.target.value }))}
                style={{ flex: 1, minWidth: 0, minHeight: 40, borderRadius: 10, border: '1px solid var(--border)', background: 'var(--surface)', padding: '0 8px', fontSize: 15 }}>
                {categories.map((cat) => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
                {activeTrips(trips).length > 0 && (
                  <optgroup label="טיולים">
                    {activeTrips(trips).map((t) => <option key={t.id} value={`trip:${t.id}`}>✈ {t.name}</option>)}
                  </optgroup>
                )}
              </select>
              <button className="chip on" onClick={() => book([c], true)}>הוספה</button>
              <button className="chip" onClick={() => book([c], false)}>דילוג</button>
            </div>
          </div>
        ))}
      </div>
      {error && <span className="small" style={{ color: 'var(--danger)', padding: '0 4px' }}>{error}</span>}
    </section>
  )
}

function Copy({ label, value }: { label: string; value: string }) {
  const [done, setDone] = useState(false)
  return (
    <div className="col" style={{ gap: 4 }}>
      <span className="small bold">{label}</span>
      <div className="row" style={{ gap: 6 }}>
        <code dir="ltr" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontSize: 13, background: 'var(--ground)', borderRadius: 8, padding: '8px 10px' }}>{value}</code>
        <button className="chip small" onClick={() => navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) })}>
          {done ? 'הועתק' : 'העתקה'}
        </button>
      </div>
    </div>
  )
}

// Turning the automation on: a personal key, and exactly what to put in the Shortcut
export function WalletSetup() {
  const [status, setStatus] = useState<{ created_at: string; last_used_at: string | null } | null | undefined>(undefined)
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const signedIn = maybeSignedIn()

  useEffect(() => {
    if (!signedIn) return
    const load = () => { if (document.visibilityState === 'visible') keyStatus().then(setStatus).catch(() => setStatus(null)) }
    load()
    document.addEventListener('visibilitychange', load)
    return () => document.removeEventListener('visibilitychange', load)
  }, [signedIn])

  const make = async () => {
    setBusy(true)
    setError('')
    try {
      setKey(await newKey())
      setStatus({ created_at: new Date().toISOString(), last_used_at: null })
    } catch {
      setError('לא הצלחתי ליצור מפתח. בדקי את החיבור לאינטרנט.')
    }
    setBusy(false)
  }
  const turnOff = async () => {
    setBusy(true)
    try {
      await revokeKey()
      setStatus(null)
      setKey('')
    } catch {
      setError('לא הצלחתי לכבות. נסי שוב.')
    }
    setBusy(false)
  }

  return (
    <section className="col" style={{ gap: 6 }}>
      <span className="section-label">חיובים אוטומטיים מ-Apple Pay</span>
      <div className="card" style={{ gap: 12, padding: 16 }}>
        {!signedIn ? (
          <span className="small">כדי שחיובים יגיעו לבד, צריך להתחבר לחשבון. <a href="#/account">להתחברות</a></span>
        ) : status === undefined ? (
          <span className="small muted">בודקת…</span>
        ) : !status ? (
          <>
            <span className="small">כל תשלום ב-Apple Pay יופיע כאן לאישור, בלי להקליד. מגדירים פעם אחת קיצור באייפון.</span>
            <button className="btn block" disabled={busy} onClick={make}>הפעלה</button>
          </>
        ) : (
          <>
            <span className="row small" style={{ gap: 6 }}>
              <Icon name="check" size={16} stroke={2.6} />
              {status.last_used_at ? `פעיל · חיוב אחרון הגיע ב-${formatDay(status.last_used_at.slice(0, 10))}` : 'פעיל · מחכה לחיוב הראשון'}
            </span>
            {!key && (
              <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                <button className="chip" disabled={busy} onClick={make}>מפתח חדש והוראות</button>
                <button className="chip" disabled={busy} onClick={turnOff}>כיבוי</button>
              </div>
            )}
          </>
        )}

        {key && (
          <div className="col" style={{ gap: 12 }}>
            <span className="small">המפתח מוצג רק עכשיו. כדאי להגדיר את הקיצור מיד:</span>
            <ol className="small" style={{ margin: 0, paddingInlineStart: 20, display: 'flex', flexDirection: 'column', gap: 6, lineHeight: 1.5 }}>
              <li>באפליקציית <b>קיצורים</b> (Shortcuts): <b>אוטומציה</b> ← <b>+</b> ← <b>עסקה</b> (Transaction).</li>
              <li>לבחור את כל הכרטיסים, ואת <b>הפעלה מיידית</b> (Run Immediately), ואז <b>הבא</b>.</li>
              <li><b>אוטומציה ריקה חדשה</b> ← להוסיף פעולה <b>קבלת התוכן של URL</b> (Get Contents of URL), ולהדביק בה את הכתובת.</li>
              <li>ללחוץ על החץ בפעולה: <b>שיטה</b> POST, <b>גוף הבקשה</b> JSON, ולהוסיף ארבעה שדות טקסט: <span dir="ltr">key</span> עם המפתח, ו-<span dir="ltr">amount</span>, <span dir="ltr">merchant</span>, <span dir="ltr">card</span> עם הנתונים של העסקה (קלט הקיצור ← סכום / סוחר / כרטיס).</li>
              <li>לשלם פעם אחת ב-Apple Pay. החיוב יופיע כאן תוך רגע.</li>
            </ol>
            <Copy label="כתובת" value={shortcutUrl()} />
            <Copy label="מפתח (key)" value={key} />
            <button className="text-btn" onClick={() => setKey('')}>סיימתי</button>
          </div>
        )}
        {error && <span className="small" style={{ color: 'var(--danger)' }}>{error}</span>}
      </div>
    </section>
  )
}
