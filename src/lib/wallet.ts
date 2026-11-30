// Apple Pay charges: an iPhone Shortcuts automation sends each Wallet payment to the account (server function
// `wallet-charge`, with a personal key); the budget screen offers them for booking, then they are deleted there.
import { cloud } from './cloud'
import type { Category, Expense } from './types'

export interface WalletCharge { id: string; amount: number; refund: boolean; merchant: string; card: string; charged_at: string }

const projectUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
// What the Shortcut posts to
export const shortcutUrl = () => (projectUrl ? `${projectUrl.replace(/\/$/, '')}/functions/v1/wallet-charge` : '')

async function call<T>(fn: string, args?: object): Promise<T> {
  const { data, error } = await (await cloud()).rpc(fn, args)
  if (error) throw new Error(error.message)
  return data as T
}

export const listCharges = () => call<WalletCharge[]>('list_wallet_charges').then((rows) => rows.map((r) => ({ ...r, amount: Number(r.amount) })))
export const resolveCharges = (ids: string[]) => call<number>('resolve_wallet_charges', { p_ids: ids })
export const newKey = () => call<string>('create_wallet_token')
export const revokeKey = () => call<void>('revoke_wallet_token')
export const keyStatus = () => call<{ created_at: string; last_used_at: string | null }[]>('wallet_token_status').then((r) => r[0] ?? null)

// The day of the charge where the phone is
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const merchantKey = (m: string) => m.trim().toLowerCase()

// The category this store went to last time, else food for supermarkets, else the first category
export function suggestCategory(merchant: string, learned: Record<string, string>, categories: Category[]) {
  const known = learned[merchantKey(merchant)]
  if (known && categories.some((c) => c.id === known)) return known
  if (/market|grocer|foods|trader joe|shoprite|stop & shop|aldi|costco|whole foods|kosher|supermarket|סופר/i.test(merchant) && categories.some((c) => c.id === 'food')) return 'food'
  return categories[0]?.id ?? ''
}

// The charge's own id becomes the expense id, so booking it twice can never add it twice
export const chargeExpense = (c: WalletCharge, categoryId: string): Expense => ({
  id: `wallet_${c.id}`,
  amount: c.amount,
  categoryId,
  note: c.merchant || 'Apple Pay',
  date: localDay(c.charged_at),
  ...(c.refund ? { refund: true } : {}),
})
