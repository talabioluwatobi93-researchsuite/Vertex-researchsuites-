import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireUser } from '@/lib/serverDb'

// Locked Vault: list the caller's own items. Money, dates and status only.
// No locked results are ever returned here.
export async function GET(req: NextRequest) {
  try {
    if (process.env.VAULT_ENABLED !== 'true') {
      return NextResponse.json({ error: 'The Locked Vault is not open yet.' }, { status: 503 })
    }
    const db = adminDb()
    if (!db) return NextResponse.json({ error: 'Service is not configured.' }, { status: 500 })
    const user = await requireUser(req, db)
    if (!user) return NextResponse.json({ error: 'Please log in to continue.' }, { status: 401 })

    const { data: items, error } = await db
      .from('vault_items')
      .select('id, order_no, feature_kind, label, status, total_price, deposit_amount, balance_amount, created_at, expires_at, paid_at, session_id, job_id')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) {
      return NextResponse.json({ error: 'Could not load your Locked Vault. Please try again.' }, { status: 500 })
    }

    const { data: w } = await db.from('wallets').select('balance').eq('id', user.id).maybeSingle()

    const out = (items || []).map((i: any) => ({
      id: i.id,
      order_no: i.order_no,
      feature_kind: i.feature_kind,
      label: i.label,
      status: i.status,
      total_price: i.total_price,
      deposit_amount: i.deposit_amount,
      balance_amount: i.balance_amount,
      created_at: i.created_at,
      expires_at: i.expires_at,
      paid_at: i.paid_at,
      has_session: !!i.session_id,
        job_id: i.job_id,
    }))

    return NextResponse.json({ ok: true, items: out, wallet_balance: w ? w.balance : null })
  } catch (e: any) {
    console.error('vault list error:', String((e && e.message) || 'unknown').slice(0, 200))
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
