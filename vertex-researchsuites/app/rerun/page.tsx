'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase';

export default function Rerun() {
  const [id, setId] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const { data, error }: any = await supabase.rpc('claim_quant_rerun', { p_report_id: id })
    if (data?.session_id) { window.location.href = '/quantitative-analysis/' + data.session_id + '/analysis'; return }
    setMsg(error ? 'Something went wrong. Please log in and try again.' : data?.error)
    setBusy(false)
  }
  return (
    <div className="vx-light">
      <h1><strong>Re-run a paid analysis (free, up to 5 times)</strong></h1>
      <p>Enter the Report ID on your paid report. Your saved data will open again.</p>
      <input value={id} onChange={(e) => setId(e.target.value)} placeholder="VRS-..." style={{ width: '100%', padding: 12, margin: '12px 0', border: '1px solid #999' }} />
      <button onClick={go} disabled={busy || !id} style={{ width: '100%', padding: 14, background: '#D4AF37', fontWeight: 700 }}>Open my analysis</button>
      <p>{msg}</p>
    </div>
  )
}
