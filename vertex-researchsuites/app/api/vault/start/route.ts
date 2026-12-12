import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireUser } from '@/lib/serverDb'

// Locked Vault: take the deposit and open a vault job.
// The price and the percent come from the database, never from the phone.
export async function POST(req: NextRequest) {
  try {
    if (process.env.VAULT_ENABLED !== 'true') {
      return NextResponse.json({ error: 'The Locked Vault is not open yet.' }, { status: 503 })
    }
    const db = adminDb()
    if (!db) return NextResponse.json({ error: 'Service is not configured.' }, { status: 500 })
    const user = await requireUser(req, db)
    if (!user) return NextResponse.json({ error: 'Please log in to continue.' }, { status: 401 })

    let kind = ''
    try {
      const b = await req.json()
      kind = String((b && b.kind) || '')
    } catch {}
    if (kind !== 'quant' && kind !== 'qual') {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }

    const label = kind === 'quant' ? 'Quantitative Analysis' : 'Qualitative Analysis'
    const { data, error } = await db.rpc('vault_start_deposit', {
      p_user_id: user.id,
      p_feature_kind: kind,
      p_label: label,
    })
    if (error || !data) {
      console.error('vault start failed:', error ? error.code || '' : 'no data')
      return NextResponse.json({ error: 'Could not process the deposit. Please try again.' }, { status: 500 })
    }

    const d: any = data
    if (d.error === 'insufficient') {
      return NextResponse.json({ error: 'insufficient', needed: d.needed, balance: d.balance }, { status: 402 })
    }
    if (d.error === 'limit') {
      return NextResponse.json({ error: 'limit', max: d.max }, { status: 409 })
    }
    if (d.error) {
      return NextResponse.json({ error: 'Could not process the deposit.' }, { status: 400 })
    }

    return NextResponse.json({
      ok: true,
      job_id: d.job_id,
      item_id: d.item_id,
      order_no: d.order_no,
      total: d.total,
      deposit: d.deposit,
      balance_due: d.balance_due,
      expires_at: d.expires_at,
      wallet_balance: d.wallet_balance,
    })
  } catch (e: any) {
    console.error('vault start error:', String((e && e.message) || 'unknown').slice(0, 200))
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
