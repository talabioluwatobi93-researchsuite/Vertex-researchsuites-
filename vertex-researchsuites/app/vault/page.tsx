'use client'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

type Item = {
  id: string
  order_no: number
  label: string | null
  feature_kind: string
  status: string
  total_price: number
  deposit_amount: number
  balance_amount: number
  expires_at: string
  has_session: boolean
  job_id: string | null
}

async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession()
  const t = data.session?.access_token
  const h: Record<string, string> = { 'Content-Type': 'application/json' }
  if (t) h['Authorization'] = 'Bearer ' + t
  return h
}

const card: React.CSSProperties = { border: '1px solid #EEEEEE', borderRadius: '12px', padding: '16px', marginBottom: '14px', backgroundColor: '#FFFFFF' }
const btn: React.CSSProperties = { backgroundColor: '#333333', color: '#FFFFFF', border: 'none', borderRadius: '10px', padding: '10px 16px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', marginRight: '10px' }
const btnLight: React.CSSProperties = { ...btn, backgroundColor: '#FFFFFF', color: '#333333', border: '1px solid #333333' }

export default function VaultPage() {
  const [items, setItems] = useState<Item[]>([])
  const [wallet, setWallet] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [previews, setPreviews] = useState<Record<string, any>>({})
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const [ready, setReady] = useState(false)
  const [confirmDeposit, setConfirmDeposit] = useState(false)

  async function startDeposit() {
    setBusy('deposit')
    setError('')
    try {
      const res = await fetch('/api/vault/start', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ kind: 'quant' }) })
      const d = await res.json()
      if (res.status === 402) {
        setError('Your wallet balance is too low. You need ' + Number(d.needed).toLocaleString() + ' for the deposit. Please top up and try again.')
        setConfirmDeposit(false)
        return
      }
      if (res.status === 409 && d.error === 'limit') {
        setError('You have reached the limit of open Vault items (' + d.max + '). Finish or unlock one first.')
        setConfirmDeposit(false)
        return
      }
      if (!res.ok || !d.job_id) {
        setError(d.error || 'Could not start. Please try again.')
        setConfirmDeposit(false)
        return
      }
      window.location.href = '/quantitative-analysis?job=' + d.job_id
    } catch {
      setError('Please try again.')
    } finally {
      setBusy('')
    }
  }

  async function load() {
    try {
      const res = await fetch('/api/vault/list', { headers: await authHeaders() })
      const d = await res.json()
      if (!res.ok) { setError(d.error || 'Could not load your Vault.'); return }
      setItems(d.items || [])
      setReady(true)
      setWallet(typeof d.wallet_balance === 'number' ? d.wallet_balance : null)
    } catch {
      setError('Could not load your Vault.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function preview(id: string) {
    setBusy(id)
    try {
      const res = await fetch('/api/vault/preview', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ item_id: id }) })
      const d = await res.json()
      if (!res.ok) { setNotes((n) => ({ ...n, [id]: d.error || 'No preview available.' })); return }
      setPreviews((p) => ({ ...p, [id]: d }))
    } catch {
      setNotes((n) => ({ ...n, [id]: 'Please try again.' }))
    } finally {
      setBusy('')
    }
  }

  async function pay(id: string) {
    setBusy(id)
    try {
      const res = await fetch('/api/vault/pay-balance', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ item_id: id }) })
      const d = await res.json()
      if (res.status === 402) {
        setNotes((n) => ({ ...n, [id]: 'Your wallet balance is too low. You need ' + Number(d.needed).toLocaleString() + ' to unlock this. Please top up and try again.' }))
        return
      }
      if (!res.ok) { setNotes((n) => ({ ...n, [id]: d.error || 'Could not process the payment.' })); return }
      window.location.href = '/bunker'
    } catch {
      setNotes((n) => ({ ...n, [id]: 'Please try again.' }))
    } finally {
      setBusy('')
    }
  }

  const statusLabel = (s: string) => (s === 'locked' ? 'Locked' : s === 'paid' ? 'Unlocked' : s === 'expired' ? 'Expired' : s)

  if (loading) return <div style={{ padding: '60px 20px', textAlign: 'center', color: '#777777', fontSize: '14px' }}>Loading your Vault...</div>

  return (
    <div style={{ maxWidth: '700px', margin: '0 auto', padding: '24px 16px' }}>
      <h1 style={{ fontSize: '20px', fontWeight: 700, color: '#333333', marginBottom: '4px' }}>Locked Vault</h1>
      <p style={{ fontSize: '13px', color: '#777777', marginBottom: '20px' }}>
        Your analyses are completed and sealed. Pay the remaining balance to unlock them.
        {wallet !== null ? ' Wallet balance: ' + Number(wallet).toLocaleString() : ''}
      </p>
      {ready && (
        <div style={card}>
          <div style={{ fontSize: '15px', fontWeight: 700, color: '#333333', marginBottom: '6px' }}>Start a Quantitative Analysis</div>
          <p style={{ fontSize: '13px', color: '#777777', margin: '0 0 10px' }}>
            Start free: upload your data and see part of your results. Pay only when you want the full results and download.</p>
          {!confirmDeposit ? (
            <button style={btn} onClick={() => setConfirmDeposit(true)}>Start free</button>
          ) : (
            <div>
              <p style={{ fontSize: '13px', color: '#333333', margin: '0 0 10px' }}>Nothing is taken from your wallet now. You can have one unpaid analysis at a time, kept for 30 days.</p>
              <button style={btn} disabled={busy === 'deposit'} onClick={startDeposit}>Yes, start free</button>
              <button style={btnLight} disabled={busy === 'deposit'} onClick={() => setConfirmDeposit(false)}>Cancel</button>
            </div>
          )}
        </div>
      )}
      {error && (
        <div style={{ backgroundColor: '#FDECEC', borderRadius: '12px', padding: '16px', marginBottom: '16px' }}>
          <p style={{ color: '#C0392B', fontSize: '14px', margin: 0 }}>{error}</p>
        </div>
      )}
      {!error && items.length === 0 && <p style={{ color: '#777777', fontSize: '14px' }}>Nothing in your Vault yet.</p>}
      {items.map((it) => {
        const pv = previews[it.id]
        const open = it.status === 'locked' || it.status === 'expired'
        return (
          <div key={it.id} style={card}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
              <span style={{ fontSize: '15px', fontWeight: 700, color: '#333333' }}>{it.label || 'Order #' + it.order_no}</span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: it.status === 'paid' ? '#2E7D32' : it.status === 'expired' ? '#C0392B' : '#D4AF37' }}>{statusLabel(it.status)}</span>
            </div>
            <p style={{ fontSize: '13px', color: '#777777', margin: '0 0 10px' }}>
              Order #{it.order_no} · Balance to pay: {Number(it.balance_amount).toLocaleString()} · Expires {new Date(it.expires_at).toLocaleDateString()}
            </p>
            {open && !it.has_session && (
              <p style={{ fontSize: '13px', color: '#777777', margin: '0 0 10px' }}>
                Waiting for your data. <a href={it.job_id ? '/quantitative-analysis?job=' + it.job_id : '/quantitative-analysis'} style={{ color: '#333333', fontWeight: 600 }}>Upload it here</a>.
              </p>
            )}
            {pv && (
              <div style={{ backgroundColor: '#F7F7F5', borderRadius: '10px', padding: '12px', marginBottom: '10px', fontSize: '13px', color: '#333333', overflowX: 'auto' }}>
                {!pv.ready ? 'Your analysis is still being prepared.' : (
                  <div>
                    <p style={{ fontWeight: 700, margin: '0 0 8px' }}>Free preview</p>
                    {(pv.demographics || []).map((t: any, ti: number) => {
                      const colours = ['#4E79A7', '#F28E2B', '#E15759', '#76B7B2', '#59A14F', '#EDC948', '#B07AA1', '#FF9DA7', '#9C755F', '#BAB0AC']
                      let total = 0
                      const stops = t.rows.map((r: any, i: number) => {
                        const from = total
                        total += Number(r.percent) || 0
                        return colours[i % 10] + ' ' + from + '% ' + total + '%'
                      }).join(', ')
                      return (
                        <div key={ti} style={{ marginBottom: '16px' }}>
                          <p style={{ fontWeight: 600, margin: '0 0 6px' }}>{t.name}</p>
                          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <tbody>
                              {t.rows.map((r: any, i: number) => (
                                <tr key={i} style={{ borderBottom: '1px solid #DDDDDD' }}>
                                  <td style={{ padding: '4px' }}><span style={{ display: 'inline-block', width: '10px', height: '10px', marginRight: '6px', backgroundColor: colours[i % 10] }} />{r.label}</td>
                                  <td style={{ padding: '4px', textAlign: 'right' }}>{r.frequency}</td>
                                  <td style={{ padding: '4px', textAlign: 'right' }}>{Number(r.percent).toFixed(1)}%</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div style={{ width: '150px', height: '150px', borderRadius: '50%', margin: '10px auto', background: 'conic-gradient(' + stops + ')' }} />
                        </div>
                      )
                    })}
                    {(pv.descriptives || []).length > 0 && (
                      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '14px' }}>
                        <thead><tr><th style={{ textAlign: 'left' }}>Variable</th><th>N</th><th>Mean</th><th>SD</th></tr></thead>
                        <tbody>
                          {pv.descriptives.map((d: any, i: number) => (
                            <tr key={i} style={{ borderBottom: '1px solid #DDDDDD', textAlign: 'center' }}>
                              <td style={{ textAlign: 'left', padding: '4px' }}>{d.name}</td><td>{d.n}</td><td>{Number(d.mean).toFixed(2)}</td><td>{Number(d.sd).toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    <div aria-hidden style={{ filter: 'blur(5px)', userSelect: 'none' }}>
                      {[90, 70, 80, 60, 85, 75].map((w, i) => (<div key={i} style={{ width: w + '%', height: '12px', margin: '8px 0', borderRadius: '4px', backgroundColor: '#BBBBBB' }} />))}
                    </div>
                    <p style={{ fontWeight: 700, textAlign: 'center' }}>The remaining tables, charts, explanations and download are locked. Pay to unlock.</p>
                  </div>
                )}
              </div>
            )}
            {notes[it.id] && <p style={{ color: '#C0392B', fontSize: '13px', margin: '0 0 10px' }}>{notes[it.id]}</p>}
            {open && it.has_session && (
              <div>
                <button style={btnLight} disabled={busy === it.id} onClick={() => preview(it.id)}>Preview</button>
                {it.status === 'locked' && <button style={btn} disabled={busy === it.id} onClick={() => pay(it.id)}>Pay balance and unlock</button>}
              </div>
            )}
            {it.status === 'paid' && <a href="/bunker" style={{ color: '#333333', fontWeight: 600, fontSize: '13px' }}>Open in Bunker</a>}
          </div>
        )
      })}
    </div>
  )
}
