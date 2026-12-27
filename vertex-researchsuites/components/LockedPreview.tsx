'use client'
import { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'

async function headers() {
  const { data } = await supabase.auth.getSession()
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token || '') }
}
const gold = { backgroundColor: '#D4AF37', color: '#333333', border: 'none', borderRadius: '10px', padding: '14px', fontSize: '14px', fontWeight: 700, width: '100%', cursor: 'pointer' } as const

const colours = ['#4E79A7', '#F28E2B', '#E15759', '#76B7B2', '#59A14F', '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F', '#BAB0AC']

function LockedPreviewInner() {
  const id = String(useParams()?.id || '')
  const [pv, setPv] = useState<any>(null)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/vault/preview', { method: 'POST', headers: await headers(), body: JSON.stringify({ session_id: id }) })
        const d = await res.json()
        if (res.ok) setPv(d); else setNote(d.error || 'No preview available.')
      } catch { setNote('Could not load the preview. Please refresh.') }
    })()
  }, [id])
  async function pay() {
    setBusy(true)
    setNote('')
    try {
      const res = await fetch('/api/vault/pay-balance', { method: 'POST', headers: await headers(), body: JSON.stringify({ item_id: pv.item_id }) })
      const d = await res.json()
      if (res.ok) { window.location.href = '/bunker'; return }
      setNote(res.status === 402 ? 'Your wallet balance is too low. Please top up and try again.' : d.error || 'Could not process the payment.')
    } catch { setNote('Please try again.') }
    setBusy(false)
  }
  if (!pv) return <p>{note || 'Loading your free preview...'}</p>
  if (!pv.ready) return <p>Your analysis is still being prepared. Please refresh shortly.</p>
  return (
    <div style={{ width: '100%', maxWidth: 900, margin: '0 auto', fontSize: 16 }}>
      <p style={{ fontWeight: 700 }}>Free preview</p>
      {(pv.demographics || []).map((t: any, ti: number) => {
        let total = 0
        const stops = t.rows.map((r: any, i: number) => {
          const from = total
          total += Number(r.percent) || 0
          return colours[i % 10] + ' ' + from + '% ' + total + '%'
        }).join(', ')
        return (
          <div key={ti} style={{ marginBottom: '16px' }}>
            <p style={{ fontWeight: 600 }}>{t.name}</p>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}><tbody>
              {t.rows.map((r: any, i: number) => (
                <tr key={i} style={{ borderBottom: '1px solid #DDDDDD' }}>
                  <td style={{ padding: '4px' }}><span style={{ display: 'inline-block', width: '10px', height: '10px', marginRight: '6px', backgroundColor: colours[i % 10] }} />{r.label}</td>
                  <td style={{ textAlign: 'right' }}>{r.frequency}</td>
                  <td style={{ textAlign: 'right' }}>{Number(r.percent).toFixed(1)}%</td>
                </tr>
              ))}
            </tbody></table>
            <div style={{ width: '150px', height: '150px', borderRadius: '50%', margin: '10px auto', background: 'conic-gradient(' + stops + ')' }} />
          </div>
        )
      })}
      {(pv.descriptives || []).length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th style={{ textAlign: 'left' }}>Variable</th><th>N</th><th>Mean</th><th>SD</th></tr></thead>
          <tbody>{pv.descriptives.map((d: any, i: number) => (
            <tr key={i} style={{ borderBottom: '1px solid #DDDDDD', textAlign: 'center' }}><td style={{ textAlign: 'left' }}>{d.name}</td><td>{d.n}</td><td>{Number(d.mean).toFixed(2)}</td><td>{Number(d.sd).toFixed(2)}</td></tr>
          ))}</tbody>
        </table>
      )}
      <div aria-hidden style={{ filter: 'blur(5px)', userSelect: 'none', margin: '14px 0' }}>
        {[90, 70, 80, 60, 85, 75].map((w, i) => <div key={i} style={{ width: w + '%', height: '12px', margin: '8px 0', borderRadius: '4px', backgroundColor: '#BBBBBB' }} />)}
      </div>
      <p style={{ fontWeight: 700, textAlign: 'center' }}>The other results, explanations and download are locked.</p>
      {pv.expired ? <p style={{ textAlign: 'center' }}>This preview has expired.</p> : !confirm ? (
        <button style={gold} onClick={() => setConfirm(true)}>Pay to unlock (₦{Number(pv.balance).toLocaleString()})</button>
      ) : (
        <button style={gold} disabled={busy} onClick={pay}>{busy ? 'Processing...' : 'Yes, take ₦' + Number(pv.balance).toLocaleString() + ' from my wallet'}</button>
      )}
      {note && <p style={{ color: '#C0392B' }}>{note}</p>}
    </div>
  )
}

export default function LockedPreview(props: any) {
  return (
    <div className="vx-light" style={{ position: 'fixed', inset: 0, zIndex: 40, overflowY: 'auto', background: '#ffffff', color: '#111111', colorScheme: 'light', padding: '16px 10px 40px' }}>
      <a href="/dashboard" style={{ display: 'inline-block', marginBottom: 12, color: '#0B2A5B', fontWeight: 700 }}>← Back to dashboard</a>
      <LockedPreviewInner {...props} />
    </div>
  )
}
