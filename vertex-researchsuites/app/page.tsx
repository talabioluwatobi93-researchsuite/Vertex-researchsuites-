import MoreTools from '@/components/MoreTools'
import PriceTag from '@/components/PriceTag'
const btn = { display: 'block', padding: '16px', borderRadius: 10, background: '#D4AF37', textAlign: 'center' as const, fontWeight: 700, margin: '20px 0' }
const sec = { padding: '28px 0', borderBottom: '1px solid #e5e5e5' }
const h2 = { fontSize: 22, fontWeight: 700, marginBottom: 12 }
const p = { marginTop: 10 }
const link = { display: 'block', marginTop: 12, textDecoration: 'underline' }

export default function Home() {
  return (
    <div className="vx-light">
      <main style={{ maxWidth: 640, margin: '0 auto', lineHeight: 1.6 }}>
        <section style={sec}>
          <h1 style={{ fontSize: 18, fontWeight: 700 }}>Vertex ResearchSuite</h1>
          <p style={p}>Final year, postgraduate and NGO researchers:</p>
          <p style={{ fontSize: 30, fontWeight: 800, lineHeight: 1.25, marginTop: 8 }}>Your data analysed in minutes, not hours or days.</p>
          <p style={p}>Upload your clean spreadsheet and enter your research details.</p>
          <p style={p}>✓ SPSS-style tables with pie charts and bar charts</p>
          <p style={p}>✓ Results calculated from your own dataset</p>
          <p style={p}>✓ Preview your results before you pay</p>
          <a href="/signup" style={btn}>Start free</a>
          <p style={p}>Full results: <PriceTag /></p>
          <a href="/login" style={link}>I already have an account</a>
          <div style={{ marginTop: 24, padding: 16, border: '2px solid #D4AF37', borderRadius: 10 }}>
            <p><strong>Academic review</strong></p>
            <p style={p}>“Having personally used Vertex Researchsuite software and explored its various features, I am impressed by its functionality, user-friendliness and suitability for academic and professional research.”</p>
            <p style={p}><strong>Prof. R. M. Adisa</strong><br />HOD, Mass Communication<br />University of Ilorin, Nigeria<br />October 2026</p>
            <a href="/academic-review" style={link}>Read the full review</a>
          </div>
        </section>
        <section style={sec}>
          <h2 style={h2}>Services</h2>
          <p style={p}>Quantitative analysis: tables, charts and statistical tests.</p>
          <MoreTools />
          <p style={p}>Pilot study: check the reliability of your questionnaire.</p>
          <p style={p}>Academic review: feedback on your research work.</p>
          <a href="/about" style={link}>What Vertex does</a>
          <a href="/academic-review" style={link}>Academic Review</a>
          <a href="/about-vertex" style={link}>About Vertex ResearchSuite</a>
        </section>
        <section style={sec}>
          <h2 style={h2}>Samples</h2>
          <p style={p}>See what a report looks like before you start.</p>
          <a href="/samples" style={link}>View samples</a>
        </section>
        <section style={sec}>
          <h2 style={h2}>Learning Centre</h2>
          <p style={p}>Simple guides for your research journey.</p>
          <a href="/manuals" style={link}>Open the Learning Centre</a>
        </section>
        <footer style={{ padding: '24px 0' }}>
          <a href="https://wa.me/2348055339926?text=Hello%2C%20I%20need%20help%20with%20Vertex%20ResearchSuite" style={link}>WhatsApp support</a>
          <a href="mailto:support@vertex-researchsuite.com" style={link}>support@vertex-researchsuite.com</a>
          <a href="/terms" style={link}>Terms</a>
          <a href="/privacy" style={link}>Privacy</a>
        </footer>
      </main>
    </div>
  )
}
