'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase';

type LocationRow = { area: string; count: string }

export default function ResponseRatePage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params.id as string

  const [distributed, setDistributed] = useState('')
  const [totalReturned, setTotalReturned] = useState('')
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const totalAdministered = Number(distributed) || 0
  const returnedNum = Number(totalReturned) || 0
  const responseRate = totalAdministered > 0 ? Math.round((returnedNum / totalAdministered) * 1000) / 10 : 0

  const handleContinue = async () => {
    if (!distributed.trim() && !totalReturned.trim()) {
      router.push(`/quantitative-analysis/${sessionId}/cross-checks`)
      return
    }
    if (!distributed.trim() || !totalReturned.trim()) {
      setErrorMsg('Enter both numbers, or leave both empty.')
      return
    }
    if (returnedNum > totalAdministered) {
      setErrorMsg('Returned responses cannot be more than administered responses.')
      return
    }

    setSaving(true)
    setErrorMsg('')

    const responseRateInfo = {
      method: '',
      locations: [],
      total_administered: totalAdministered,
      total_returned: returnedNum,
      response_rate_percent: responseRate,
    }

    const { error } = await supabase
      .from('quantitative_analysis_sessions')
      .update({ response_rate_info: responseRateInfo })
      .eq('id', sessionId)

    if (error) {
      setErrorMsg(`Save failed: ${error.message}`)
      setSaving(false)
      return
    }

    router.push(`/quantitative-analysis/${sessionId}/cross-checks`)
  }

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', padding: '24px 16px' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Response Rate</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>Enter both numbers to show your response rate, or tap Continue to skip.</p>

      <div style={{ marginBottom: 16 }}>
        <label style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}>Number of questionnaires distributed (optional)</label>
        <input type="number" placeholder="e.g. 420" value={distributed} onChange={e => setDistributed(e.target.value)} style={{ width: '100%', padding: 10, border: '1px solid #999', borderRadius: 8 }} />
      </div>

      <div style={{ border: '1px solid #e2e2e2', borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <label style={{ fontWeight: 600, display: 'block', marginBottom: 8 }}>Total number returned (optional)</label>
        <input
          type="number"
          placeholder="e.g. 401"
          value={totalReturned}
          onChange={e => setTotalReturned(e.target.value)}
          style={{ width: '100%', padding: 8, borderRadius: 6, border: '1px solid #ccc' }}
        />
        {totalAdministered > 0 && totalReturned && (
          <p style={{ marginTop: 12, fontWeight: 600 }}>Response rate: {responseRate}%</p>
        )}
      </div>

      {errorMsg && (
        <p style={{ color: '#c0392b', background: '#fdecea', padding: 10, borderRadius: 6, marginBottom: 16 }}>{errorMsg}</p>
      )}

      <button
        onClick={handleContinue}
        disabled={saving}
        style={{
          width: '100%',
          padding: 14,
          borderRadius: 8,
          border: 'none',
          background: '#e6b800',
          fontWeight: 700,
          fontSize: 16,
          cursor: saving ? 'not-allowed' : 'pointer',
        }}
      >
        {saving ? 'Saving...' : 'Continue'}
      </button>
    </div>
  )
}
