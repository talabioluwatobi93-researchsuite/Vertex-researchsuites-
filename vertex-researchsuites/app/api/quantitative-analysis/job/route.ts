import { NextRequest, NextResponse } from 'next/server'
import { adminDb, requireUser } from '@/lib/serverDb'
import { markJob } from '@/lib/jobGate'
import { checkOpenJob } from '@/lib/jobOpen'
import { requireSessionAccess } from '@/lib/sessionAuth'

// Checks the logged-in user has an open Quantitative Analysis purchase,
// and closes it once the analysis session has been saved.
export async function POST(req: NextRequest) {
  try {
    const db = adminDb()
    if (!db) return NextResponse.json({ error: 'Service is not configured.' }, { status: 500 })
    const user = await requireUser(req, db)
    if (!user) return NextResponse.json({ error: 'Please log in to continue.' }, { status: 401 })
    // Vault deposit job: acts only if the phone sends a jobId whose feature is quant_vault
    let vb: any = null
    try { vb = await req.clone().json() } catch {}
    const vJobId = vb && vb.jobId ? String(vb.jobId) : ''
    if (vJobId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(vJobId)) {
      const { data: vj, error: vje } = await db.from('feature_jobs').select('id,user_id,feature,status,deadline_at').eq('id', vJobId).maybeSingle()
      if (vje) return NextResponse.json({ error: 'Could not check your purchase. Please try again.' }, { status: 500 })
      if (vj && vj.feature === 'quant_vault') {
        if (process.env.VAULT_ENABLED !== 'true') return NextResponse.json({ error: 'Not available yet.' }, { status: 409 })
        if (vj.user_id !== user.id) return NextResponse.json({ error: 'This purchase was not found.' }, { status: 409 })
        if (vj.status !== 'open' || new Date(vj.deadline_at).getTime() <= Date.now()) {
          return NextResponse.json({ error: 'This deposit has expired or is already used.' }, { status: 409 })
        }
        if (vb.action === 'done') {
          const sid = vb.sessionId ? String(vb.sessionId) : ''
          const acc = await requireSessionAccess(req, sid, 'quantitative_analysis_sessions')
          if (!acc.ok) return NextResponse.json({ error: acc.error }, { status: 409 })
          const { data: lk, error: lke } = await db.rpc('vault_link_session', { p_user_id: user.id, p_job_id: vJobId, p_session_id: sid })
          if (lke || !lk || (lk as any).error) {
            return NextResponse.json({ error: 'Could not link your upload to your deposit. Please try again.' }, { status: 409 })
          }
          await markJob(db, user.id, vJobId, 'delivered')
          await markJob(db, user.id, vJobId, 'done')
        }
        return NextResponse.json({ ok: true })
      }
    }
    const gate = await checkOpenJob(db, user.id, 'quant_new_analysis')
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status })
    let action = 'check'
    try {
      const b = await req.json()
      if (b && b.action) action = String(b.action)
    } catch {}
    if (action === 'done') {
      await markJob(db, user.id, gate.jobId, 'delivered')
      await markJob(db, user.id, gate.jobId, 'done')
    }
    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('quant job route failed:', e)
    return NextResponse.json({ error: 'Could not check your purchase. Please try again.' }, { status: 500 })
  }
}
