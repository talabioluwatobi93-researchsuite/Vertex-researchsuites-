'use client'
import PriceTag from '@/components/PriceTag'
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

async function headers() {
  const { data } = await supabase.auth.getSession()
  return { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token || '') }
}
const gold = { backgroundColor: '#D4AF37', color: '#333333', border: 'none', borderRadius: '10px', padding: '14px', fontSize: '14px', fontWeight: 700, width: '100%', cursor: 'pointer' } as const

function StartFreeInner() {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  async function start() {
    setBusy(true)
    setNote('')
    try {
      const res = await fetch('/api/vault/start', { method: 'POST', headers: await headers(), body: JSON.stringify({ kind: 'quant' }) })
      const d = await res.json()
      if (res.ok && d.job_id) { window.location.href = '/quantitative-analysis?job=' + d.job_id; return }
      setNote(d.error === 'limit' ? 'limit' : d.error || 'Could not start. Please try again.')
    } catch { setNote('Could not start. Please try again.') }
    setBusy(false)
  }
  return (
    <span style={{ display: 'block', marginTop: '10px' }}>
      <button style={gold} disabled={busy} onClick={start}>{busy ? 'Starting...' : 'Start free'}</button>
      {note === 'limit' && <a href="/vault" style={{ display: 'block', marginTop: '8px', color: '#333333' }}>You already have an unpaid analysis. Open it here.</a>}
      {note && note !== 'limit' && <span style={{ display: 'block', marginTop: '8px', color: '#C0392B' }}>{note}</span>}
    </span>
  )
}

export default function StartFree(props: any) {
  return <div className="vx-light"><StartFreeInner {...props} /><div className="vx-perks">
<h2><strong>Premium-quality results in minutes, not hours or days.</strong></h2>
<p>Fast, clear and simple analysis, prepared from the data you provide.</p>
<h3><strong>What you get when you unlock (<PriceTag />)</strong></h3>
<p>✓ Full results for the tests you select</p>
<p>✓ Clear tables and coloured charts in APA-style layout</p>
<p>✓ Plain explanations under your tables, from your own results</p>
<p>✓ Repeat runs: up to 5 for regression, up to 3 for t-test, ANOVA, Mann-Whitney, Kruskal-Wallis and moderation</p>
<p>✓ Editable report to download</p>
</div></div>
}
