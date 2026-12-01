import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { todayISO } from '../lib/dates'
import { allTaken, newMedId, takenOn, toggleTaken } from '../lib/meds'
import { Sheet } from './ui'
import { Icon } from './Icon'

// The list with a tick per medicine, for today
export function MedsChecklist({ day }: { day: string }) {
  const { medicines, medsLog, setMedsLog } = useStore()
  const taken = takenOn(medsLog, day)
  return (
    <div className="group">
      {medicines.map((m) => {
        const on = taken.has(m.id)
        return (
          <button key={m.id} className="group-row" role="checkbox" aria-checked={on} onClick={() => setMedsLog((log) => toggleTaken(log, day, m.id))}
            style={{ minHeight: 56, gap: 14, width: '100%', border: 0, background: 'transparent', textAlign: 'start', font: 'inherit', color: 'inherit' }}>
            <span className="task-check" aria-hidden style={{ pointerEvents: 'none' }}>
              <span style={on ? { background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' } : undefined}>
                {on && <Icon name="check" size={14} stroke={3} />}
              </span>
            </span>
            <span style={{ flex: 1, fontSize: 17, fontWeight: 600, ...(on ? { color: 'var(--muted)', textDecoration: 'line-through' } : {}) }}>{m.name}</span>
          </button>
        )
      })}
    </div>
  )
}

// Changing the list: rename, remove, add
function MedsEditor({ onDone }: { onDone: () => void }) {
  const { medicines, setMedicines } = useStore()
  const [rows, setRows] = useState(medicines)
  const [extra, setExtra] = useState('')
  const save = () => {
    const kept = rows.map((r) => ({ ...r, name: r.name.trim() })).filter((r) => r.name)
    setMedicines(extra.trim() ? [...kept, { id: newMedId(), name: extra.trim() }] : kept)
    onDone()
  }
  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="group">
        {rows.map((r) => (
          <div key={r.id} className="group-row" style={{ gap: 8 }}>
            <input aria-label="שם" value={r.name} onChange={(e) => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, name: e.target.value } : x)))}
              style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, font: 'inherit' }} />
            <button className="icon-btn" style={{ border: 0, background: 'var(--ground)' }} aria-label={`מחיקת ${r.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>
              <Icon name="x" size={16} />
            </button>
          </div>
        ))}
        <div className="group-row">
          <input aria-label="תרופה או ויטמין חדש" placeholder="+ להוסיף (למשל ברזל)" value={extra} onChange={(e) => setExtra(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && extra.trim()) {
                setRows((rs) => [...rs, { id: newMedId(), name: extra.trim() }])
                setExtra('')
              }
            }}
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', fontSize: 17, font: 'inherit' }} />
        </div>
      </div>
      <button className="btn block" onClick={save}>שמירה</button>
    </div>
  )
}

function MedsSheet({ onClose }: { onClose: () => void }) {
  const { medicines, medsLog } = useStore()
  const [editing, setEditing] = useState(false)
  const today = todayISO()
  const done = allTaken(medicines, medsLog, today)
  return (
    <Sheet title={editing ? 'התרופות הקבועות שלי' : 'לקחת היום את הכדורים?'} onClose={onClose}>
      {editing ? (
        <MedsEditor onDone={() => setEditing(false)} />
      ) : (
        <div className="col" style={{ gap: 12 }}>
          {medicines.length ? <MedsChecklist day={today} /> : <span className="muted">הרשימה ריקה. אפשר להוסיף תרופות וויטמינים.</span>}
          <button className="btn block" onClick={onClose}>{done ? 'לקחתי הכל' : 'סגירה'}</button>
          <button className="text-btn" onClick={() => setEditing(true)}>עריכת הרשימה</button>
        </div>
      )}
    </Sheet>
  )
}

// Asks once a day, the first time the app is opened (or brought back) on a new day, unless all were already ticked
export function MedsPrompt({ route }: { route: string }) {
  const { medicines, medsLog, medsAsked, setMedsAsked } = useStore()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible' || route === 'shopping-store' || route === 'activity-print') return
      const today = todayISO()
      if (medsAsked === today || !medicines.length) return
      setMedsAsked(today)
      if (!allTaken(medicines, medsLog, today)) setOpen(true)
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [route, medicines, medsLog, medsAsked, setMedsAsked])
  return open ? <MedsSheet onClose={() => setOpen(false)} /> : null
}

// Home: today's ticks at a glance
export function MedsCard() {
  const { medicines, medsLog } = useStore()
  const [open, setOpen] = useState(false)
  const today = todayISO()
  const taken = takenOn(medsLog, today)
  const count = medicines.filter((m) => taken.has(m.id)).length
  if (!medicines.length) return null
  const done = count === medicines.length
  return (
    <>
      {done ? (
        <button className="card link-card" onClick={() => setOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, border: 0, font: 'inherit', textAlign: 'start', color: 'inherit' }}>
          <Icon name="check" size={18} stroke={2.6} />
          <span style={{ flex: 1, fontWeight: 600 }}>לקחת את כל הכדורים היום</span>
        </button>
      ) : (
        <section className="col" style={{ gap: 8 }}>
          <div className="section-head"><h2>כדורים להיום</h2><button className="text-btn" onClick={() => setOpen(true)}>{count} מתוך {medicines.length}</button></div>
          <MedsChecklist day={today} />
        </section>
      )}
      {open && <MedsSheet onClose={() => setOpen(false)} />}
    </>
  )
}
