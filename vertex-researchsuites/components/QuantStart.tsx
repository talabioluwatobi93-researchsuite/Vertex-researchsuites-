'use client'
import PriceTag from '@/components/PriceTag'
import { useEffect, useState, type ReactNode } from 'react'
import { supabase } from '@/lib/supabase'
import StartFree from '@/components/StartFree'

export default function QuantStart({ children }: { children: ReactNode }) {
  const [granted, setGranted] = useState<boolean | null>(null)
  const [price, setPrice] = useState<number | null>(null)
  useEffect(() => {
    (async () => {
      const g = await supabase.rpc('grant_available', { p_feature: 'quant_new_analysis' })
      const p = await supabase.from('feature_pricing').select('price').eq('feature_name', 'quant_new_analysis').maybeSingle()
      setPrice(p.data ? Number(p.data.price) : null)
      setGranted(g.data === true)
    })()
  }, [])
  if (granted === null) return <p style={{ padding: '24px', textAlign: 'center' }}>Loading...</p>
  if (granted) return <>{children}</>
  return (
    <div style={{ maxWidth: '420px', margin: '0 auto', padding: '24px 20px', color: '#333333' }}>
      <h1 style={{ fontSize: '22px', fontWeight: 700 }}>Quantitative Analysis</h1>
      <p>Upload your data and run your analysis free. You will see your first demographic tables, pie charts and descriptive statistics.</p>
      <p>Pay only when you want the full results and download{price ? ': \u20A6' + price.toLocaleString() : ''}.</p>
      <StartFree />
      <p style={{ fontSize: '13px', color: '#777777' }}>One unpaid analysis at a time, kept for 30 days.</p>
<div style={{ marginTop: 20, lineHeight: 1.6, color: '#111111' }}>
<p><strong>What you get when you unlock (<PriceTag />)</strong></p>
<p>✓ Full results for the tests you select</p>
<p>✓ Clear tables and coloured charts in APA-style layout</p>
<p>✓ Plain explanations under your tables, from your own results</p>
<p>✓ Repeat runs: up to 5 for regression, up to 3 for t-test, ANOVA, Mann-Whitney, Kruskal-Wallis and moderation</p>
<p>✓ Editable report to download</p>
</div>
<div style={{ marginTop: 24, lineHeight: 1.6, color: '#111111' }}>
<p><strong>Does your spreadsheet contain word answers?</strong></p>
<p>Use Quantitative Data Cleaning to turn them into numbers. Your first 3 cleanings are free.</p>
<a href="/data-cleaning/pricing" style={{ display: 'block', marginTop: 12, padding: 14, borderRadius: 10, background: '#D4AF37', textAlign: 'center', fontWeight: 700 }}>Start cleaning</a>
</div>
<div style={{ marginTop: 24, lineHeight: 1.6, color: '#111111' }}>
<p><strong>Spending hours transcribing your interviews, or paying too much for it?</strong></p>
<p>Try Voice Transcription. Your first transcription, up to 5 minutes, is free in global languages, so you can check the quality before you pay.</p>
<p>After that: global languages <PriceTag name="voice_global_per_min" /> per minute, African languages <PriceTag name="voice_african_per_min" /> per minute.</p>
<a href="/voice-transcription" style={{ display: 'block', marginTop: 12, padding: 14, borderRadius: 10, background: '#D4AF37', textAlign: 'center', fontWeight: 700 }}>Start transcribing</a>
<p style={{ marginTop: 20 }}><strong>Transcripts ready? Begin your qualitative analysis for <PriceTag name="qualitative_analysis" />.</strong></p>
<a href="/qualitative-analysis/pricing" style={{ display: 'block', marginTop: 12, padding: 14, borderRadius: 10, background: '#D4AF37', textAlign: 'center', fontWeight: 700 }}>See what you get</a>
</div>
    </div>
  )
}
