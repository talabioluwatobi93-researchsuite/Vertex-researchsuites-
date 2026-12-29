'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'

const gold = { background: '#D4AF37', color: '#333333', border: 'none', borderRadius: 10, padding: 14, width: '100%', fontWeight: 700 }

async function post(url: string, body: any) {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token || '') }, body: JSON.stringify(body) })
  return { res, d: await res.json() }
}

export default function PilotPreview() {
  const id = String(useParams()?.id || '')
  const [pv, setPv] = useState<any>(null)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const done = () => { window.location.href = '/pilot-study/' + id + '/results' }

  useEffect(() => {
    post('/api/pilot-study/calculate', { sessionId: id })
      .then(({ res, d }) => { if (!res.ok) setNote(d.error || 'No preview available.'); else if (d.locked) setPv(d); else done() })
      .catch(() => setNote('Could not load the preview. Please refresh.'))
  }, [id])

  async function pay() {
    setBusy(true)
    setNote('')
    try {
      const { res, d } = await post('/api/vault/pay-balance', { item_id: pv.itemId })
      if (res.ok) return done()
      setNote(res.status === 402 ? 'Your wallet balance is too low. Please top up and try again.' : d.error || 'Could not process the payment.')
    } catch { setNote('Please try again.') }
    setBusy(false)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 40, overflowY: 'auto', background: '#ffffff', color: '#111111', padding: 16 }}>
      <a href="/dashboard" style={{ color: '#0B2A5B', fontWeight: 700 }}>Back to dashboard</a>
      {!pv && <p>{note || 'Preparing your free preview...'}</p>}
      {pv && <div style={{ maxWidth: 600, margin: '16px auto' }}>
        <h2 style={{ fontWeight: 700 }}>Free preview</h2>
        <p><strong>{pv.first.name}</strong></p>
        <p>Cronbach’s alpha: <strong>{typeof pv.first.alpha === 'number' ? pv.first.alpha.toFixed(3) : 'N/A'}</strong> ({pv.first.k} items, N = {pv.first.n})</p>
        <div aria-hidden style={{ filter: 'blur(5px)', margin: '16px 0' }}>
          {[90, 70, 80, 60, 85, 75].map((w) => <div key={w} style={{ width: w + '%', height: 12, margin: '8px 0', background: '#BBBBBB' }} />)}
        </div>
        <p style={{ fontWeight: 700 }}>The other results, explanations and download are locked.</p>
        {pv.expired ? <p>This preview has expired.</p> : <button style={gold} disabled={busy} onClick={() => (confirm ? pay() : setConfirm(true))}>
          {busy ? 'Processing...' : (confirm ? 'Yes, take ₦' : 'Pay to unlock ₦') + pv.balance.toLocaleString() + (confirm ? ' from my wallet' : '')}
        </button>}
        {note && <p style={{ color: '#C0392B' }}>{note}</p>}
      </div>}
    </div>
  )
}
