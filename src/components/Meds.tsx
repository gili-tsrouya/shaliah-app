import { useState } from 'react'
import { useStore } from '../lib/store'
import { todayISO } from '../lib/dates'
import { allTaken, newMedId, takenOn, toggleTaken } from '../lib/meds'
import { Sheet } from './ui'
import { Icon } from './Icon'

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
              style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', font: 'inherit', fontSize: 17 }} />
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
            style={{ flex: 1, minWidth: 0, border: 0, background: 'transparent', font: 'inherit', fontSize: 17 }} />
        </div>
      </div>
      <button className="btn block" onClick={save}>שמירה</button>
    </div>
  )
}

// Home: one quiet line under the weather until everything is taken today, then it disappears.
// Tapping a name ticks it; tapping "כדורים" opens the list for changes.
export function MedsLine() {
  const { medicines, medsLog, setMedsLog } = useStore()
  const [editing, setEditing] = useState(false)
  const today = todayISO()
  const taken = takenOn(medsLog, today)
  if (!medicines.length || allTaken(medicines, medsLog, today)) return null
  return (
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
      <button className="text-btn small muted" style={{ padding: 0, fontWeight: 600 }} onClick={() => setEditing(true)} aria-label="כדורים להיום, עריכת הרשימה">כדורים:</button>
      {medicines.map((m) => {
        const on = taken.has(m.id)
        return (
          <button key={m.id} role="checkbox" aria-checked={on} onClick={() => setMedsLog((log) => toggleTaken(log, today, m.id))}
            style={{ border: '1px solid var(--border)', background: on ? 'var(--ground)' : 'transparent', color: on ? 'var(--muted)' : 'inherit',
              textDecoration: on ? 'line-through' : 'none', font: 'inherit', borderRadius: 999, padding: '3px 10px', fontSize: 13, fontWeight: 600, lineHeight: 1.4, minHeight: 28 }}>
            {m.name}
          </button>
        )
      })}
      {editing && (
        <Sheet title="הכדורים הקבועים שלי" onClose={() => setEditing(false)}>
          <MedsEditor onDone={() => setEditing(false)} />
        </Sheet>
      )}
    </div>
  )
}
