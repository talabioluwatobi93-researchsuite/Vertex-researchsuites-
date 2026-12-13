import Link from "next/link";

const NAVY = "#0b1f3a";
const GOLD = "#D4AF37";

const FAQ_ITEMS = [
  { q: "What is Vertex Researchsuite?", a: "Vertex Researchsuite helps with research topics and proposals, pilot studies, quantitative data cleaning, quantitative and qualitative data analysis, voice transcription and report restyling. You pay only for what you use, with no subscription." },
  { q: "Who is Vertex for?", a: "Vertex is for students, researchers, research organisations, institutions, marketing researchers and anyone who needs clear, fast research support." },
  { q: "Why are the features so cheap? Is it a scam?", a: "No. Vertex is a registered business, Vertex Data Labs (Registration No. 9986884). It is affordable because it is automated. There are no analyst hours to bill, so you pay for the tool and not for someone’s time. You also never pay blindly: you see the exact fee before anything runs, you pay from your own wallet only for what you use, and every purchase gives you a receipt in Purchase History. Try a small feature first, such as Voice Transcription, and judge the quality yourself." },
  { q: "Will cheaper analysis make me doubt the quality?", a: "Price reflects automation, not quality. The same standard tests are used, and you get results in minutes. Vertex supports your work and does not replace your supervisor, so review the output against your study before you submit." },
  { q: "Are the results accurate?", a: "Results are produced by Vertex’s statistical arithmetic analysis engine. Every output comes with tables and a plain-language interpretation. As with any statistical tool, check your variables, names, quotes and interpretation before you submit." },
  { q: "Are the analysis features trying to replace human analysts?", a: "No. Vertex does not replace analysts or your supervisor. It makes routine analysis faster, easier and clearer for everyone, so you can spend your time understanding and writing up your results. We are adding how-to videos to guide you through each feature step by step." },
  { q: "How do I add money to my wallet, and what is the minimum?", a: "Open your wallet, tap Top Up and pay with Paystack. The minimum deposit is ₦500." },
  { q: "Where do I find my receipt?", a: "After a purchase, open Purchase History to view or download your receipt." },
  { q: "How does Voice Transcription work, and how long can an upload be?", a: "Upload one audio file at a time. African languages: up to 5 minutes per upload. Global languages: up to 5 minutes per upload. Your first global-language transcription of up to 5 minutes is free (transcript only). A bigger upgrade is coming soon." },
  { q: "Will I be able to upload longer audio?", a: "Yes. Longer uploads are in development by our tech team, and we will announce them as soon as they are ready." },
  { q: "Do I earn from the people my referrals refer?", a: "No. You earn only on deposits made by people you referred directly. To get your personal link, open the Referral feature in your account." },
];

const FEATURES = [
  { name: "Research Topics & Proposals", desc: "Get 5 tailored topic suggestions, then a full proposal for the one you choose." },
  { name: "Pilot Study & Reliability Test", desc: "Cronbach's alpha for every construct, with a written interpretation and a Word report." },
  { name: "Quantitative Data Cleaning", desc: "Turn word answers like 'Strongly Agree' into numbers, with a codebook." },
  { name: "Quantitative Data Analysis", desc: "13 types of analysis with tables, charts, interpretation, Chapter 5 and defense prep." },
  { name: "Qualitative Data Analysis", desc: "Themes, a codebook and an inter-coder reliability result from your transcript." },
  { name: "Voice Transcription & Analysis", desc: "Transcripts for African and global languages, with code-switching and speaker labels where available. Your first global-language transcription of up to 5 minutes is free (transcript only)." },
  { name: "Restyle Your Report", desc: "Upload a Word report and get it back in your chosen citation style." },
];

const BOX = { background: "rgba(255,255,255,0.04)", borderRadius: 12, padding: "14px 16px", marginTop: 14, textAlign: "left" as const };
const H2 = { color: GOLD, fontSize: 18, fontWeight: 700, margin: "0 0 8px", textAlign: "center" as const };
const BTN = { display: "block", border: "2px solid " + GOLD, color: GOLD, fontWeight: 700, padding: "14px", borderRadius: 10, textAlign: "center" as const, textDecoration: "none", marginTop: 10 };

export default function Home() {
  return (
    <div style={{ background: NAVY, minHeight: "100vh", color: "white", fontFamily: "Arial", display: "flex", alignItems: "center", justifyContent: "center", padding: "32px 20px" }}>
      <div style={{ maxWidth: 560, textAlign: "center", lineHeight: 1.6 }}>

        {/* 1. WELCOME */}
        <h1 style={{ fontSize: 34, margin: "0 0 10px" }}>Vertex ResearchSuite</h1>
        <p style={{ color: GOLD, fontSize: 19, fontWeight: 700, margin: "0 0 6px" }}>Smarter Research, Better Decisions, Primed for Excellence</p>
        <p style={{ color: "#cfd8e6", fontSize: 15, margin: "0 0 22px" }}>Built for Africa, to the world.</p>
        <p style={{ color: "#e6ecf5", fontSize: 15, margin: "0 0 22px" }}>Built for students and researchers who want clear results, fast.</p>
        <p style={{ color: "#e6ecf5", fontSize: 16, margin: "0 0 26px" }}>
          Vertex ResearchSuite brings your whole research workflow into one place: topics and proposals, pilot studies, data cleaning, quantitative and qualitative analysis, voice transcription in African and global languages, and report restyling. Every result is explained in plain language, and you always see the fee before anything runs.
        </p>

        {/* 2. SIGN UP */}
        <Link replace href="/signup" style={{ display: "block", background: GOLD, color: "#333333", fontWeight: 700, padding: "14px", borderRadius: 10, textDecoration: "none", marginBottom: 12 }}>
          Accept and Sign up
        </Link>
        <p style={{ color: "#cfd8e6", fontSize: 13, margin: "0 0 10px" }}>
          By continuing you accept the{" "}
          <Link href="/terms" style={{ color: GOLD }}>Terms</Link> and{" "}
          <Link href="/privacy" style={{ color: GOLD }}>Privacy Policy</Link>.
        </p>
        <p style={{ color: "#cfd8e6", fontSize: 13, margin: "0 0 14px" }}>
          Works on any phone, tablet or laptop. Every user, whether a student, researcher, NGO or organisation, gets the same premium quality and standard results on any device.
        </p>
        <Link replace href="/login" style={{ color: "#cfd8e6", fontSize: 14 }}>Already have an account? Login</Link>
        <div style={{ marginTop: 10 }}>
          <Link href="/manuals" style={{ color: GOLD, fontSize: 13 }}>Watch demos and guides → Vertex Learning Centre</Link>
        </div>

        {/* 3. ABOUT */}
        <div style={{ ...BOX, marginTop: 32 }}>
          <h2 style={H2}>About Vertex ResearchSuite</h2>
          <p style={{ color: "#e6ecf5", fontSize: 13, lineHeight: 1.6, margin: 0 }}>
            Vertex ResearchSuite was built to remove the financial, technical and border barriers between African students and academic excellence. It was founded by Talabi Oluwatobi Samuel, a Mass Communication graduate of the University of Ilorin, and is operated by Vertex Data Labs.
          </p>
          <Link href="/about-vertex" style={{ color: GOLD, fontSize: 13, display: "block", marginTop: 8 }}>Read the full story →</Link>
        </div>

        {/* 4. WHAT VERTEX DOES */}
        <div style={{ ...BOX, marginTop: 24 }}>
          <h2 style={H2}>What Vertex does</h2>
          {FEATURES.map((f, i) => (
            <Link key={f.name} href="/about" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", padding: "10px 0", borderBottom: i < FEATURES.length - 1 ? "1px solid rgba(255,255,255,0.12)" : "none" }}>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", color: GOLD, fontWeight: 700, fontSize: 14 }}>{f.name}</span>
                <span style={{ display: "block", color: "#e6ecf5", fontSize: 13, lineHeight: 1.5 }}>{f.desc}</span>
              </span>
              <span style={{ color: GOLD, fontSize: 18 }}>›</span>
            </Link>
          ))}
        </div>

        {/* 5. SAMPLE OUTPUTS */}
        <p style={{ color: "#cfd8e6", fontSize: 13, margin: "24px 0 0" }}>See real examples of what Vertex produces.</p>
        <Link href="/samples" style={BTN}>Show all sample outputs</Link>

        {/* 6. ACADEMIC REVIEW */}
        <div style={{ ...BOX, marginTop: 24 }}>
          <h2 style={H2}>Academic Review</h2>
          <p style={{ color: "#cfd8e6", fontSize: 12, textAlign: "center", margin: "0 0 8px" }}>Personal review by Prof. R. M. Adisa</p>
          <p style={{ color: "#e6ecf5", fontSize: 16, lineHeight: 1.7, fontStyle: "italic", margin: 0 }}>
            “Having personally used Vertex Researchsuite software and explored its various features, I am impressed by its functionality, user-friendliness and suitability for academic and professional research.”
          </p>
          <p style={{ color: GOLD, fontSize: 12, fontWeight: 700, margin: "8px 0 0" }}>
            Prof. R. M. Adisa, Head of Department, Mass Communication, University of Ilorin, Nigeria
          </p>
          <Link href="/academic-review" style={{ display: "block", border: "2px solid " + GOLD, color: GOLD, fontWeight: 700, padding: "12px", borderRadius: 10, textAlign: "center", textDecoration: "none", marginTop: 14 }}>Read Full Academic Review →</Link>
        </div>

        {/* 7. LEARNING CENTRE */}
        <div style={{ ...BOX, marginTop: 24, textAlign: "center" }}>
          <h2 style={H2}>Vertex Learning Centre</h2>
          <p style={{ color: "#e6ecf5", fontSize: 13, margin: "0 0 4px" }}>Watch demonstrations. Learn the procedures. Understand your results.</p>
          <Link href="/manuals" style={BTN}>Vertex Learning Centre</Link>
        </div>

        {/* 8. FAQ */}
        <div style={{ marginTop: 24, textAlign: "left" }}>
          <details style={{ background: "rgba(255,255,255,.04)", borderRadius: 12, padding: "12px 14px" }}>
            <summary style={{ color: GOLD, fontSize: 18, fontWeight: 700, cursor: "pointer", textAlign: "center" }}>Frequently Asked Questions</summary>
            <div style={{ marginTop: 12 }}>
              {FAQ_ITEMS.map((item) => (
                <details key={item.q} style={{ background: "rgba(255,255,255,0.06)", borderRadius: 10, padding: "12px 14px", marginBottom: 8 }}>
                  <summary style={{ color: "white", fontWeight: 700, fontSize: 14, cursor: "pointer" }}>{item.q}</summary>
                  <p style={{ color: "#e6ecf5", fontSize: 13, lineHeight: 1.6, margin: "8px 0 0" }}>{item.a}</p>
                </details>
              ))}
            </div>
          </details>
        </div>

        {/* 9. FOOTER (founder line removed) */}
        <div style={{ marginTop: 24, fontSize: 11, lineHeight: 1.6, color: "#8a97ab", textAlign: "center" }}>
          <p style={{ margin: "0 0 4px 0" }}>© 2026 Vertex Data Labs. All rights reserved.</p>
          <p style={{ margin: "0 0 4px 0" }}>Powered by Google, Amazon Web Services (AWS) and Paystack.</p>
          <p style={{ margin: 0 }}>Vertex ResearchSuite is a product of Vertex Data Labs, a Nigerian software business registered with the Corporate Affairs Commission (CAC). Registration No. 9986884.</p>
          <p style={{ margin: "4px 0 0" }}>Need help? Email <a href="mailto:support@vertex-researchsuite.com" style={{ color: "inherit" }}>support@vertex-researchsuite.com</a></p>
          <p style={{ margin: "4px 0 0" }}>or chat on WhatsApp: <a href="https://wa.me/2348055339926?text=Hello%2C%20I%20need%20help%20with%20Vertex%20ResearchSuite" style={{ color: "inherit" }}>0805 533 9926</a></p>
          <p style={{ margin: "4px 0 0" }}>Support hours: Mon-Sat, 9am-6pm (WAT)</p>
          <p style={{ margin: "4px 0 0" }}>The statistical engine, formulas, note-taking tools and other features in Vertex ResearchSuite are designed specifically for Vertex ResearchSuite.</p>
        </div>

      </div>
    </div>
  );
}
