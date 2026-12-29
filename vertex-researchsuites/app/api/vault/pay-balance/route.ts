import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireUser } from '@/lib/serverDb'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Locked Vault: pay the balance and unlock. The server re-checks the wallet.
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
    try {
      const b = await req.json()
      itemId = String((b && b.item_id) || '')
    } catch {}
    if (!UUID_RE.test(itemId)) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }

    const { data: item, error: itemErr } = await db
      .from('vault_items')
      .select('id, session_id, status')
      .eq('id', itemId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (itemErr) {
      return NextResponse.json({ error: 'Could not check this item. Please try again.' }, { status: 500 })
    }
    if (!item) return NextResponse.json({ error: 'Item not found.' }, { status: 404 })
    if (!item.session_id) {
      return NextResponse.json({ error: 'Upload your data and run the analysis first.' }, { status: 409 })
    }

    const { data, error } = await db.rpc('vault_pay_balance', {
      p_user_id: user.id,
      p_item_id: itemId,
    })
    if (error || !data) {
      console.error('vault pay failed:', error ? error.code || '' : 'no data')
      return NextResponse.json({ error: 'Could not process the payment. Please try again.' }, { status: 500 })
    }

    const d: any = data
    if (d.error === 'insufficient') {
      return NextResponse.json({ error: 'insufficient', needed: d.needed, balance: d.balance }, { status: 402 })
    }
    if (d.error === 'expired') {
      return NextResponse.json({ error: 'This item has expired.' }, { status: 410 })
    }
    if (d.error) {
      return NextResponse.json({ error: 'Could not process the payment.' }, { status: 400 })
    }

    // Restore sealed results into the session after payment (idempotent)
    try {
      const { data: pRow } = await db
        .from('vault_payloads')
        .select('payload')
        .eq('item_id', itemId)
        .eq('user_id', user.id)
        .maybeSingle()
      const pl: any = pRow?.payload
      if (pl && pl.kind === 'pilot') {
        const { error: pErr } = await db.from('pilot_study_sessions')
          .update({ results: pl.results, interpretation: pl.interpretation, status: 'completed', results_ready_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(), updated_at: new Date().toISOString() })
          .eq('id', item.session_id).eq('user_id', user.id)
        if (pErr) throw pErr
      } else if (pl && pl.results && pl.interpretation) {
        const { data: sess, error: sErr } = await db
          .from('quantitative_analysis_sessions')
          .select('interpretation')
          .eq('id', item.session_id)
          .single()
        if (sErr) throw sErr
        if (!sess?.interpretation) {
          const { data: haveB, error: hErr } = await db
            .from('bunker_items')
            .select('id')
            .eq('user_id', user.id)
            .eq('content_reference', item.session_id)
            .in('item_type', ['quantitative_analysis_dataset', 'quantitative_analysis_report'])
          if (hErr) throw hErr
          if (!haveB || haveB.length === 0) {
            const { error: bErr } = await db.from('bunker_items').insert([
              { user_id: user.id, item_name: 'Quantitative Analysis \u2013 Cleaned Dataset', item_type: 'quantitative_analysis_dataset', content_reference: item.session_id, is_read: false },
              { user_id: user.id, item_name: 'Quantitative Analysis \u2013 Full Report', item_type: 'quantitative_analysis_report', content_reference: item.session_id, is_read: false },
            ])
            if (bErr) throw bErr
          }
          const { error: uErr } = await db
            .from('quantitative_analysis_sessions')
            .update({
              results: pl.results,
              results_json: pl.results,
              interpretation: pl.interpretation,
              discussion: pl.discussion || '',
              table_interpretations: pl.table_interpretations || {},
              results_ready_at: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
              results_revealed: true,
            })
            .eq('id', item.session_id)
          if (uErr) throw uErr
        }
      }
    } catch (e: any) {
      console.error('vault restore failed:', String((e && e.message) || 'unknown').slice(0, 200))
      return NextResponse.json({ error: 'Payment received, but unlocking failed. Please press again.' }, { status: 500 })
    }

    return NextResponse.json({
      ok: true,
      already_paid: !!d.already_paid,
      item_id: d.item_id,
      order_no: d.order_no,
      balance_paid: d.balance_paid ?? 0,
      total_paid: d.total_paid ?? null,
      wallet_balance: d.wallet_balance ?? null,
    })
  } catch (e: any) {
    console.error('vault pay error:', String((e && e.message) || 'unknown').slice(0, 200))
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
