// Shopping list: write it down at home, tick it off in the store, then book the receipt in the budget.
import type { Expense, ShoppingItem, ShoppingLearned } from './types'

// In the order you walk through a supermarket
export const AISLES = [
  { id: 'produce', label: 'ירקות ופירות' },
  { id: 'bread', label: 'לחם ומאפים' },
  { id: 'dairy', label: 'חלב וביצים' },
  { id: 'meat', label: 'בשר ודגים' },
  { id: 'pantry', label: 'מזווה' },
  { id: 'frozen', label: 'קפואים' },
  { id: 'drinks', label: 'שתייה' },
  { id: 'home', label: 'ניקיון ובית' },
  { id: 'care', label: 'טיפוח' },
  { id: 'other', label: 'אחר' },
] as const

export type AisleId = (typeof AISLES)[number]['id']

// Hebrew and English word starts. A keyword must start a word ("תות" is not inside "פיתות"), and the longest
// match wins ("peanut butter" is pantry even though "butter" is dairy)
const WORDS: [AisleId, string[]][] = [
  ['frozen', ['קפוא', 'גלידה', 'frozen', 'ice cream']],
  ['produce', ['עגבני', 'מלפפון', 'בננ', 'תפוח', 'תפוז', 'בצל', 'שום', 'גזר', 'פלפל', 'אבוקדו', 'לימון', 'חסה', 'כרוב', 'ענבים', 'תות', 'אפרסק', 'קישוא', 'חציל', 'בטטה', 'פטרוזיליה', 'כוסברה', 'פירות', 'ירקות', 'banana', 'apple', 'tomato', 'onion', 'avocado', 'lettuce', 'berries']],
  ['bread', ['לחם', 'פית', 'בייגל', 'לחמני', 'חלה', 'טורטיי', 'קרואסון', 'מאפ', 'bread', 'bagel', 'pita', 'tortilla']],
  ['dairy', ['חלב', 'ביצ', 'גבינ', 'קוטג', 'יוגורט', 'חמאה', 'שמנת', 'לבנה', 'מוצרל', 'milk', 'egg', 'cheese', 'yogurt', 'butter', 'cream cheese']],
  ['meat', ['עוף', 'בשר', 'דג', 'סלמון', 'טונה', 'שניצל', 'הודו', 'נקניק', 'chicken', 'beef', 'fish', 'salmon', 'tuna', 'turkey']],
  ['drinks', ['מים', 'מיץ', 'סודה', 'בירה', 'יין', 'קולה', 'water', 'juice', 'soda', 'beer', 'wine', 'coke']],
  ['home', ['נייר', 'סבון כלים', 'אקונומיקה', 'שקיות', 'ספוג', 'אבקת כביסה', 'מרכך כביסה', 'נוזל', 'מגבונ', 'אלומיניום', 'paper towel', 'toilet paper', 'detergent', 'trash bag', 'sponge']],
  ['care', ['שמפו', 'מרכך שיער', 'משחת שיניים', 'מברשת', 'דאודורנט', 'סבון', 'קרם', 'תחבושות', 'טמפונ', 'shampoo', 'toothpaste', 'deodorant', 'soap']],
  ['pantry', ['פסטה', 'אורז', 'שמן', 'קפה', 'תה', 'סוכר', 'קמח', 'מלח', 'חומוס', 'טחינה', 'שימורי', 'קורנפלקס', 'דגני', 'שיבולת', 'ריבה', 'דבש', 'חמאת בוטנים', 'תבלינ', 'רוטב', 'קטשופ', 'מיונז', 'עדשים', 'שוקולד', 'חטיפ', 'במבה', 'ביסלי', 'pasta', 'rice', 'oil', 'coffee', 'tea', 'sugar', 'flour', 'cereal', 'oats', 'peanut butter', 'sauce', 'snack']],
]

const normal = (name: string) => name.trim().replace(/\s+/g, ' ')
export const keyOf = (name: string) => normal(name).toLowerCase()

// Where an item goes: where she put it last time, else by its words, else "other"
export function guessAisle(name: string, learned: Record<string, ShoppingLearned> = {}): AisleId {
  const known = learned[keyOf(name)]?.aisle
  if (known) return known as AisleId
  const n = keyOf(name)
  const starts = n.split(' ').map((_, i, ws) => ws.slice(i).join(' '))
  const has = (w: string) => starts.some((s) => s.startsWith(w))
  // Anything frozen is in the freezers, whatever it is ("ירקות קפואים")
  if (WORDS[0][1].some(has)) return 'frozen'
  let best: [AisleId, number] = ['other', 0]
  for (const [aisle, words] of WORDS) {
    for (const w of words) if (w.length > best[1] && has(w)) best = [aisle, w.length]
  }
  return best[0]
}

// "2 חלב", "חלב 2" or "חלב x2" → quantity 2
export function parseEntry(raw: string): { name: string; qty?: number } {
  const text = normal(raw)
  const m = text.match(/^(\d{1,3})\s+(.+)$/) ?? text.match(/^(.+?)\s+[x×*]?(\d{1,3})$/)
  if (!m) return { name: text }
  const [name, qty] = /^\d/.test(m[1]) ? [m[2], Number(m[1])] : [m[1], Number(m[2])]
  return qty > 1 ? { name: normal(name), qty } : { name: normal(name) }
}

// Adds an entry; the same product already on the list gets its quantity raised instead of a second row
export function addItem(items: ShoppingItem[], raw: string, learned: Record<string, ShoppingLearned>, id: string): ShoppingItem[] {
  const { name, qty } = parseEntry(raw)
  if (!name) return items
  const same = items.find((it) => keyOf(it.name) === keyOf(name) && !it.done)
  if (same) return items.map((it) => (it === same ? { ...it, qty: (it.qty ?? 1) + (qty ?? 1) } : it))
  return [...items, { id, name, qty, aisle: guessAisle(name, learned) }]
}

export const byAisle = (items: ShoppingItem[]) =>
  AISLES.map((a) => ({ ...a, items: items.filter((it) => (it.aisle ?? 'other') === a.id) })).filter((a) => a.items.length)

// Things bought at least twice before and not on the list now, most often first
export function usualItems(learned: Record<string, ShoppingLearned>, items: ShoppingItem[], max = 8) {
  const onList = new Set(items.filter((it) => !it.done).map((it) => keyOf(it.name)))
  return Object.entries(learned)
    .filter(([k, l]) => l.count >= 2 && !onList.has(k))
    .sort(([, a], [, b]) => b.count - a.count || (b.last ?? '').localeCompare(a.last ?? ''))
    .slice(0, max)
    .map(([, l]) => l.name)
}

// Finishing a trip: what was ticked comes off the list and counts as bought; the rest stays for next time
export function finishTrip(items: ShoppingItem[], learned: Record<string, ShoppingLearned>, today: string) {
  const bought = items.filter((it) => it.done)
  const remaining = items.filter((it) => !it.done)
  const nextLearned = { ...learned }
  for (const it of bought) {
    const k = keyOf(it.name)
    const before = nextLearned[k]
    nextLearned[k] = { name: it.name, aisle: it.aisle ?? 'other', count: (before?.count ?? 0) + 1, last: today }
  }
  return { bought, remaining, learned: nextLearned }
}

// Remembers a section she chose by hand, so the item goes there next time too
export const learnAisle = (learned: Record<string, ShoppingLearned>, name: string, aisle: AisleId) => {
  const k = keyOf(name)
  return { ...learned, [k]: { name: learned[k]?.name ?? normal(name), aisle, count: learned[k]?.count ?? 0, last: learned[k]?.last } }
}

export const tripExpense = (id: string, amount: number, categoryId: string, count: number, today: string): Expense =>
  ({ id, amount: Math.round(amount * 100) / 100, categoryId, note: count === 1 ? 'קנייה בסופר (מוצר אחד)' : `קנייה בסופר (${count} מוצרים)`, date: today })

// The list as plain text for sharing (WhatsApp, Notes, a friend going to the store): what is still to buy, by section
export function shoppingText(items: ShoppingItem[]) {
  const sections = byAisle(items.filter((it) => !it.done))
  return ['🛒 רשימת קניות', ...sections.map((a) => [`\n${a.label}`, ...a.items.map((it) => `• ${it.name}${it.qty && it.qty > 1 ? ` (${it.qty})` : ''}`)].join('\n'))].join('\n')
}

// Share sheet where the phone has one, otherwise copy; returns what happened
export async function shareShopping(items: ShoppingItem[]): Promise<'shared' | 'copied' | 'cancelled'> {
  const text = shoppingText(items)
  if (navigator.share) {
    try {
      await navigator.share({ text })
      return 'shared'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText(text)
  return 'copied'
}
