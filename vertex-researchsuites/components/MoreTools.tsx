import PriceTag from '@/components/PriceTag'

const navy = '#0B2A5B'
const box = { marginTop: 16, padding: 16, border: '2px solid ' + navy, borderRadius: 10, background: '#FFFFFF', color: '#111111' }
const head = { color: navy, fontWeight: 700 }
const btn = { display: 'block', marginTop: 12, padding: 14, borderRadius: 10, background: '#D4AF37', color: navy, textAlign: 'center' as const, fontWeight: 700 }

export default function MoreTools() {
  return (
    <div>
      <div style={box}>
        <p style={head}>Does your spreadsheet contain word answers?</p>
        <p>Use Quantitative Data Cleaning to turn them into numbers. Your first 3 cleanings are free.</p>
        <a href="/data-cleaning/pricing" style={btn}>Start cleaning</a>
      </div>
      <div style={box}>
        <p style={head}>Spending hours transcribing your interviews, or paying too much for it?</p>
        <p>Try Voice Transcription. Your first transcription, up to 5 minutes, is free in global languages, so you can check the quality before you pay.</p>
        <p>After that: global languages <PriceTag name="voice_global_per_min" /> per minute, African languages <PriceTag name="voice_african_per_min" /> per minute.</p>
        <a href="/voice-transcription" style={btn}>Start transcribing</a>
      </div>
      <div style={box}>
        <p style={head}>Transcripts ready? Begin your qualitative analysis for <PriceTag name="qualitative_analysis" />.</p>
        <a href="/qualitative-analysis/pricing" style={btn}>See what you get</a>
      </div>
    </div>
  )
}
