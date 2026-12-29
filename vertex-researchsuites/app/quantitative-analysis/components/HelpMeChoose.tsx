'use client'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'

const gold = { background: '#D4AF37', color: '#0B2A5B', border: 'none', borderRadius: 8, padding: '10px 16px', fontWeight: 700, marginRight: 10 }

export default function HelpMeChoose({ sessionId, onUse, testFor }: { sessionId: string; testFor: (id: string) => string | null; onUse: (x: any) => any }) {
  const [items, setItems] = useState<any[] | null>(null)
  const [done, setDone] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function call(body: any) {
    const { data } = await supabase.auth.getSession()
    const res = await fetch('/api/quantitative-analysis/match-questions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token || '') },
      body: JSON.stringify({ sessionId, ...body }),
    })
    const d = await res.json()
    if (!res.ok) throw new Error(d.error || 'Could not suggest. Please choose below.')
    return d.items as any[]
  }

  async function start() {
    setBusy(true)
    setNote('')
    try {
      const found = await call({})
      setItems(found.map((x) => x.test === 'difference' ? { ...x, test: ((t) => t === 'ttest' && /mann.?whitney/i.test(x.text) ? 'mannwhitney' : t === 'anova' && /kruskal/i.test(x.text) ? 'kruskalwallis' : t)(testFor(x.predictorIds[0])) } : x))
      if (!found.length) setNote('No research questions were entered. Please choose below.')
    } catch (e: any) { setNote(e.message) }
    setBusy(false)
  }

  function yes(x: any) {
    if (onUse(x) === false) { setDone((d) => ({ ...d, [x.n]: 'Not added. Please choose it yourself below.' })); return }
    setDone((d) => ({ ...d, [x.n]: 'Added. You can check it below.' }))
    call({ confirm: x.n, test: x.test }).catch(() => setNote('Added below, but your confirmation was not saved.'))
  }

  return (
    <div style={{ background: '#ffffff', color: '#111111', border: '2px solid #0B2A5B', borderRadius: 10, padding: 14, marginBottom: 14 }}>
      <p style={{ fontWeight: 700, color: '#0B2A5B' }}>Not sure what to choose?</p>
      {!items && <button type="button" style={gold} disabled={busy} onClick={start}>{busy ? 'Reading your questions...' : 'Help me choose'}</button>}
      {(items || []).map((x) => (
        <div key={x.n} style={{ borderTop: '1px solid #ddd', padding: '10px 0' }}>
          <p><strong>Your question:</strong> {x.text}</p>
          {!x.test && <p>Please choose this one yourself below.</p>}
          {x.test && <p><strong>We will compare:</strong> {x.predictors} with {x.outcome}</p>}
          {x.test && <p><strong>Test:</strong> {x.test === 'paired' ? 'Paired t-test, to compare two measures from the same people' : x.test === 'wilcoxon' ? 'Wilcoxon, to compare two measures from the same people' : x.test === 'mannwhitney' ? 'Mann-Whitney, to compare two groups' : x.test === 'kruskalwallis' ? 'Kruskal-Wallis, to compare three or more groups' : x.test === 'twowayanova' ? 'Two-way ANOVA, to see the effect of two groupings' : x.test === 'chisquare' ? 'Chi-square, to see if two groupings are associated' : x.test === 'mediation' ? 'Mediation, to see if the effect works through ' + x.midName : x.test === 'moderation' ? 'Moderation, to see if ' + x.midName + ' changes the effect' : x.test === 'ttest' ? 't-test, to compare two groups' : x.test === 'anova' ? 'ANOVA, to compare three or more groups' : x.test === 'correlation' ? 'Correlation, to see if they rise or fall together' : 'Regression, to see if one predicts the other'}</p>}
          {x.test && !done[x.n] && <button type="button" style={gold} onClick={() => yes(x)}>Yes, correct</button>}
          {x.test && !done[x.n] && <button type="button" onClick={() => setDone((d) => ({ ...d, [x.n]: 'Choose your own below.' }))}>Change</button>}
          {done[x.n] && <p style={{ fontWeight: 700 }}>{done[x.n]}</p>}
        </div>
      ))}
      {note && <p>{note}</p>}
    </div>
  )
}
