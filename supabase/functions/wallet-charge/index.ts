// An Apple Pay charge from the iPhone Shortcuts automation ("Transaction"), which cannot sign in.
// POST {"key": "shw_…", "amount": "$12.34", "merchant": "…", "card": "…"}
// The personal key (made in the app) says whose charge it is; the database keeps only its hash.
import { cors, json, serverDb } from '../_shared/server.ts'

const MAX_BODY = 4096
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '')

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (req.method !== 'POST') return json({ error: 'post_only' }, 405)
  const raw = await req.text()
  if (raw.length > MAX_BODY) return json({ error: 'too_large' }, 413)
  let body: Record<string, unknown>
  try {
    body = JSON.parse(raw)
  } catch {
    return json({ error: 'not_json' }, 400)
  }
  const key = text(body.key, 100)
  if (!key) return json({ error: 'no_key' }, 401)
  const { data, error } = await serverDb().rpc('add_wallet_charge', {
    p_token: key, p_amount: text(body.amount, 40), p_merchant: text(body.merchant, 200), p_card: text(body.card, 100),
  })
  if (error) {
    // the database explains: unknown key, unreadable amount, too many waiting
    const status = error.code === '28000' ? 401 : error.code === '22023' ? 400 : error.code === '54000' ? 429 : 500
    if (status === 500) console.error('wallet-charge failed', error.message)
    return json({ error: status === 401 ? 'unknown_key' : status === 400 ? 'unreadable_amount' : status === 429 ? 'too_many_waiting' : 'failed' }, status)
  }
  return json({ result: data })
})
