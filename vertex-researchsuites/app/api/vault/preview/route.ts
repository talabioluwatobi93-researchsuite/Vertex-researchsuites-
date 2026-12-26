import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireUser } from '@/lib/serverDb'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Locked Vault preview: counts only. Never returns statistics or interpretation text.
export async function POST(req: NextRequest) {
  try {
    if (process.env.VAULT_ENABLED !== 'true') {
      return NextResponse.json({ error: 'The Locked Vault is not open yet.' }, { status: 503 })
    }
    const db = adminDb()
    if (!db) return NextResponse.json({ error: 'Service is not configured.' }, { status: 500 })
    const user = await requireUser(req, db)
    if (!user) return NextResponse.json({ error: 'Please log in to continue.' }, { status: 401 })

    let itemId = ''
    let sessionId = ''
    try {
      const b = await req.json()
      itemId = String((b && b.item_id) || '')
      sessionId = String((b && b.session_id) || '')
    } catch {}
    if (UUID_RE.test(sessionId)) {
      const { data: found } = await db.from('vault_items').select('id').eq('session_id', sessionId).eq('user_id', user.id).in('status', ['locked', 'expired']).limit(1)
      itemId = found && found[0] ? String(found[0].id) : ''
    }
    if (!UUID_RE.test(itemId)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }

    const { data: item, error: iErr } = await db
      .from('vault_items')
      .select('id, status, balance_amount')
      .eq('id', itemId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (iErr) return NextResponse.json({ error: 'Please try again.' }, { status: 500 })
    if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 })
    if (item.status !== 'locked' && item.status !== 'expired') {
      return NextResponse.json({ error: 'No preview for this item.' }, { status: 409 })
    }

    const { data: row, error: pErr } = await db
      .from('vault_payloads')
      .select('payload')
      .eq('item_id', itemId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (pErr) return NextResponse.json({ error: 'Please try again.' }, { status: 500 })
    const pl: any = row && row.payload
    if (!pl || !pl.results) {
      return NextResponse.json({ ok: true, ready: false })
    }
    const n = (v: any) => (typeof v === 'number' && isFinite(v) ? v : null)
    const res: any = pl.results
    const freq: any[] = Array.isArray(res.frequencyTables) ? res.frequencyTables : []
    const desc: any[] = Array.isArray(res.descriptives) ? res.descriptives : []
    // Only the free part is sent. Locked results never leave the server.
    return NextResponse.json({
      ok: true,
      ready: true,
      item_id: itemId,
      balance: Number(item.balance_amount),
      expired: item.status === 'expired',
      sampleSize: n(res.sampleSize),
      demographics: freq.slice(0, 2).map((t: any) => ({
        name: String(t.name || ''),
        rows: (t.rows || []).map((r: any) => ({ label: String(r.label), frequency: n(r.frequency), percent: n(r.percent) })),
      })),
      descriptives: desc.map((d: any) => ({ name: String(d.name || ''), n: n(d.n), mean: n(d.mean), sd: n(d.sd) })),
    })
  } catch (e: any) {
    console.error('vault preview error:', String((e && e.message) || 'unknown').slice(0, 200))
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
