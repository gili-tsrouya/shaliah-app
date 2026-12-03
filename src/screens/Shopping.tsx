import { useEffect, useState } from 'react'
import { useStore, newId } from '../lib/store'
import { budgetSummary, spentInCategory } from '../lib/derive'
import { todayISO } from '../lib/dates'
import { AISLES, addItem, byAisle, finishTrip, learnAisle, shareShopping, tripExpense, usualItems, type AisleId } from '../lib/shopping'
import type { ShoppingItem } from '../lib/types'
import { BackLink, Sheet, TasksTabs } from '../components/ui'
import { Icon } from '../components/Icon'

const qtyText = (it: ShoppingItem) => (it.qty && it.qty > 1 ? `×${it.qty}` : '')

// The list, written at home: one line to add, sorted by store section, "usually buy" chips
export function Shopping() {
  const { shopping, setShopping, shoppingLearned, setShoppingLearned } = useStore()
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<ShoppingItem | null>(null)
  const left = shopping.filter((it) => !it.done)
  const [shared, setShared] = useState('')
  const share = () => shareShopping(shopping).then((r) => {
    if (r === 'copied') { setShared('הרשימה הועתקה'); setTimeout(() => setShared(''), 2000) }
  }).catch(() => setShared('לא הצלחתי לשתף'))
  const usual = usualItems(shoppingLearned, shopping)

  const add = (raw: string) => setShopping((items) => addItem(items, raw, shoppingLearned, newId()))
  const toggle = (id: string) => setShopping((items) => items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)))

  return (
    <main className="screen">
      <h1>משימות</h1>
      <TasksTabs active="shopping" toBuy={left.length} />

      <form className="row" style={{ background: 'var(--surface)', borderRadius: 12, padding: 4, gap: 4 }}
        onSubmit={(e) => { e.preventDefault(); if (draft.trim()) add(draft); setDraft('') }}>
        <label htmlFor="shop-add" className="sr-only">מוצר חדש</label>
        <input id="shop-add" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="מה צריך לקנות? אפשר: 2 חלב" autoComplete="off"
          style={{ flex: 1, minWidth: 0, height: 44, border: 0, background: 'transparent', padding: '0 12px', fontSize: 16 }} />
        <button type="submit" className="icon-btn solid" style={{ borderRadius: 10, width: 44, height: 44 }} aria-label="להוסיף לרשימה"><Icon name="plus" size={20} stroke={2.4} /></button>
      </form>

      {usual.length > 0 && (
        <section className="col" style={{ gap: 6 }}>
          <span className="section-label">קונה בדרך כלל</span>
          <div className="chips" style={{ gap: 6 }}>
            {usual.map((name) => <button key={name} className="chip" onClick={() => add(name)}>+ {name}</button>)}
          </div>
        </section>
      )}

      {shopping.length === 0 && <p className="empty">הרשימה ריקה. מה שתכתבי כאן יסודר לפי מחלקות בסופר.</p>}

      {byAisle(shopping).map((a) => (
        <section key={a.id} className="col" style={{ gap: 6 }}>
          <div className="section-head" style={{ padding: '0 4px' }}>
            <span className="section-label" style={{ padding: 0 }}>{a.label}</span>
            <span className="small muted">{a.items.length}</span>
          </div>
          <div className="group">
            {a.items.map((it) => (
              <div key={it.id} className="group-row" style={{ minHeight: 52 }}>
                <button className="task-check" role="checkbox" aria-checked={!!it.done} aria-label={`סימון ${it.name}`} onClick={() => toggle(it.id)}>
                  <span style={it.done ? { background: 'var(--accent)' } : undefined} />
                </button>
                <button className="task-title" onClick={() => setEditing(it)}>
                  <span style={{ fontSize: 17, fontWeight: 600, ...(it.done ? { color: 'var(--muted)', textDecoration: 'line-through' } : {}) }}>{it.name}</span>
                </button>
                {qtyText(it) && <span className="tag paid" dir="ltr" style={{ alignSelf: 'center' }}>{qtyText(it)}</span>}
              </div>
            ))}
          </div>
        </section>
      ))}

      {left.length > 0 && (
        <button className="text-btn row" style={{ alignSelf: 'center', gap: 6 }} onClick={share}>
          <Icon name="share" size={18} /> {shared || 'שיתוף הרשימה'}
        </button>
      )}

      {left.length > 0 && (
        <a href="#/shopping-store" className="btn block row" style={{ justifyContent: 'center', gap: 8, textDecoration: 'none', borderRadius: 14, minHeight: 52 }}>
          <Icon name="cart" size={20} /> יוצאת לסופר
        </a>
      )}

      {editing && (
        <ItemSheet item={editing} onClose={() => setEditing(null)}
          onSave={(next) => {
            setShopping((items) => items.map((it) => (it.id === next.id ? next : it)))
            if (next.aisle !== editing.aisle) setShoppingLearned((l) => learnAisle(l, next.name, next.aisle as AisleId))
          }}
          onDelete={() => setShopping((items) => items.filter((it) => it.id !== editing.id))} />
      )}
    </main>
  )
}

function ItemSheet({ item, onClose, onSave, onDelete }: { item: ShoppingItem; onClose: () => void; onSave: (it: ShoppingItem) => void; onDelete: () => void }) {
  const [name, setName] = useState(item.name)
  const [qty, setQty] = useState(item.qty ?? 1)
  const [aisle, setAisle] = useState(item.aisle ?? 'other')
  return (
    <Sheet title="עריכה" onClose={onClose}>
      <form className="col" style={{ gap: 14 }} onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        onSave({ ...item, name: name.trim(), qty: qty > 1 ? qty : undefined, aisle })
        onClose()
      }}>
        <label className="field">מה<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <div className="field">
          <span>כמה</span>
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="icon-btn" aria-label="פחות" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>−</button>
            <span className="bold" style={{ minWidth: 28, textAlign: 'center', fontSize: 18 }} aria-live="polite">{qty}</span>
            <button type="button" className="icon-btn" aria-label="עוד אחד" onClick={() => setQty(qty + 1)}>+</button>
          </div>
        </div>
        <label className="field">מחלקה בסופר
          <select value={aisle} onChange={(e) => setAisle(e.target.value)}>
            {AISLES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </label>
        <button className="btn block" type="submit">שמירה</button>
        <button type="button" className="btn danger block" onClick={() => { onDelete(); onClose() }}>להוריד מהרשימה</button>
      </form>
    </Sheet>
  )
}

// Keeps the screen on while shopping, where the phone supports it
function useWakeLock() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    if (!nav.wakeLock) return
    let lock: { release: () => Promise<void> } | null = null
    let alive = true
    const take = () => nav.wakeLock!.request('screen').then((l) => {
      if (!alive) return l.release()
      lock = l
      setOn(true)
    }).catch(() => setOn(false))
    // The lock is dropped when the app goes to the background; take it again on return
    const onShow = () => { if (document.visibilityState === 'visible') take() }
    take()
    document.addEventListener('visibilitychange', onShow)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onShow)
      lock?.release().catch(() => {})
    }
  }, [])
  return on
}

// In the store: big rows, ticked items drop into the cart
export function ShoppingStore() {
  const { shopping, setShopping } = useStore()
  const [finishing, setFinishing] = useState(false)
  const awake = useWakeLock()
  const left = shopping.filter((it) => !it.done)
  const cart = shopping.filter((it) => it.done)
  const total = shopping.length
  const toggle = (id: string) => setShopping((items) => items.map((it) => (it.id === id ? { ...it, done: !it.done } : it)))

  return (
    <main className="screen" style={{ paddingBottom: 140 }}>
      <div className="title-row">
        <BackLink href="#/shopping" label="לרשימה" />
        {awake && <span className="row small bold" style={{ color: 'var(--muted)', gap: 6 }}><Icon name="sun" size={16} />המסך נשאר דלוק</span>}
      </div>
      <div className="col" style={{ gap: 8 }}>
        <h1>בסופר</h1>
        <span className="bold" style={{ color: 'var(--ink2)' }}>
          {total === 0 ? 'הרשימה ריקה' : left.length === 0 ? 'הכול בעגלה' : `${cart.length} מתוך ${total} בעגלה · נשארו ${left.length}`}
        </span>
        {total > 0 && (
          <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={cart.length} aria-label="כמה כבר בעגלה" style={{ height: 8 }}>
            <div style={{ width: `${Math.round((cart.length / total) * 100)}%` }} />
          </div>
        )}
      </div>

      {byAisle(left).map((a) => (
        <section key={a.id} className="col" style={{ gap: 6 }}>
          <span className="section-label">{a.label}</span>
          <div className="group">
            {a.items.map((it) => (
              <button key={it.id} className="group-row" role="checkbox" aria-checked={false} onClick={() => toggle(it.id)} style={{ minHeight: 64, gap: 14 }}>
                <span style={{ width: 28, height: 28, borderRadius: 14, border: '2px solid var(--accent)', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, fontSize: 19, fontWeight: 700 }}>{it.name}</span>
                {qtyText(it) && <span className="bold" dir="ltr" style={{ fontSize: 16, background: 'var(--ground)', borderRadius: 8, padding: '2px 10px' }}>{qtyText(it)}</span>}
              </button>
            ))}
          </div>
        </section>
      ))}

      {cart.length > 0 && (
        <section className="col" style={{ gap: 6 }}>
          <span className="section-label">בעגלה</span>
          <div className="group">
            {cart.map((it) => (
              <button key={it.id} className="group-row" role="checkbox" aria-checked onClick={() => toggle(it.id)} style={{ minHeight: 52, gap: 14 }}>
                <span style={{ width: 28, height: 28, borderRadius: 14, background: 'var(--accent)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="check" size={16} stroke={3} /></span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600, color: 'var(--muted)', textDecoration: 'line-through' }}>{it.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div style={{ position: 'fixed', insetInline: 0, bottom: 0, background: 'var(--ground)', borderTop: '1px solid var(--hair)', padding: '12px 20px calc(env(safe-area-inset-bottom) + 14px)', zIndex: 10 }}>
        <div style={{ maxWidth: 560, margin: '0 auto' }}>
          <button className="btn block" style={{ borderRadius: 14, minHeight: 54, fontSize: 17 }} disabled={total === 0} onClick={() => setFinishing(true)}>סיום קנייה</button>
        </div>
      </div>

      {finishing && <FinishSheet onClose={() => setFinishing(false)} />}
    </main>
  )
}

// Bought items come off the list, the rest stays; the receipt total can go to the budget
function FinishSheet({ onClose }: { onClose: () => void }) {
  const { shopping, setShopping, shoppingLearned, setShoppingLearned, categories, expenses, setExpenses, settings, profile } = useStore()
  const today = todayISO()
  const bought = shopping.filter((it) => it.done)
  const missing = shopping.filter((it) => !it.done)
  const [amount, setAmount] = useState('')
  const [cat, setCat] = useState(() => (categories.some((c) => c.id === 'food') ? 'food' : categories[0]?.id ?? ''))
  const value = Number(amount.replace(',', '.').replace(/[^0-9.]/g, '')) || 0
  const thisMonth = budgetSummary(expenses, settings.monthlyBudget, today, profile.savingGoal).thisMonth
  const category = categories.find((c) => c.id === cat)
  const leftNow = category ? category.plan - spentInCategory(thisMonth, cat) : 0
  // Whole dollars stay short ($600); anything with cents shows both digits ($552.20)
  const fmt = (n: number) => {
    const v = Math.abs(Math.round(n * 100) / 100)
    return (n < 0 ? '-$' : '$') + v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })
  }

  const save = () => {
    const trip = finishTrip(shopping, shoppingLearned, today)
    setShopping(trip.remaining)
    setShoppingLearned(trip.learned)
    if (value > 0 && cat) setExpenses((xs) => [...xs, tripExpense(newId(), value, cat, trip.bought.length, today)])
    onClose()
    location.hash = '#/shopping'
  }

  return (
    <Sheet title="סיום קנייה" onClose={onClose}>
      <div className="group">
        <div className="group-row" style={{ minHeight: 52 }}>
          <Icon name="check" size={20} stroke={2.6} />
          <span className="bold" style={{ flex: 1 }}>{bought.length === 1 ? 'מוצר אחד בעגלה' : `${bought.length} מוצרים בעגלה`}</span>
          <span className="small muted">יורדים מהרשימה</span>
        </div>
        {missing.length > 0 && (
          <div className="group-row" style={{ minHeight: 52, alignItems: 'flex-start' }}>
            <span style={{ width: 20, height: 20, borderRadius: 10, border: '2px dashed #B8BCC3', flexShrink: 0, marginTop: 2 }} />
            <span className="col" style={{ gap: 2, flex: 1 }}>
              <span className="bold">{missing.length === 1 ? `לא נמצא: ${missing[0].name}` : `${missing.length} לא נמצאו: ${missing.slice(0, 4).map((it) => it.name).join(', ')}${missing.length > 4 ? '…' : ''}`}</span>
              <span className="small muted">נשארים ברשימה לפעם הבאה</span>
            </span>
          </div>
        )}
      </div>

      <section className="col" style={{ gap: 8 }}>
        <label htmlFor="trip-amount" className="section-label">כמה יצא? (לא חובה)</label>
        <div className="row" style={{ background: 'var(--surface)', borderRadius: 14, padding: '0 16px', minHeight: 64 }}>
          <span aria-hidden="true" style={{ fontSize: 30, fontWeight: 800, color: 'var(--muted)' }}>$</span>
          <input id="trip-amount" inputMode="decimal" dir="ltr" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0"
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 32, fontWeight: 800, padding: '0 6px', textAlign: 'left' }} />
        </div>
        {categories.length > 0 && (
          <div className="chips" role="radiogroup" aria-label="קטגוריה בתקציב" style={{ gap: 6 }}>
            {categories.map((c) => (
              <button key={c.id} role="radio" aria-checked={c.id === cat} className={`chip ${c.id === cat ? 'on' : ''}`} onClick={() => setCat(c.id)}>{c.name}</button>
            ))}
          </div>
        )}
        <span className="small" style={{ color: 'var(--ink2)', padding: '0 4px' }}>
          {value > 0 && category ? `ב${category.name} נשאר החודש ${fmt(leftNow)}, אחרי הקנייה ${fmt(leftNow - value)}` : 'בלי סכום, שום דבר לא נרשם בתקציב'}
        </span>
      </section>

      <button className="btn block" style={{ borderRadius: 14, minHeight: 54 }} onClick={save}>{value > 0 ? 'שמירה והוספה לתקציב' : 'שמירה'}</button>
    </Sheet>
  )
}
