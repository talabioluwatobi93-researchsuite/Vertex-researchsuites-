import Link from "next/link";

export const metadata = { title: "Academic Review | Vertex ResearchSuite" };

const NAVY = "#0b1f3a";
const GOLD = "#D4AF37";

export default function AcademicReview() {
  return (
    <div style={{ background: NAVY, minHeight: "100vh", color: "white", fontFamily: "Arial", padding: "32px 20px" }}>
      <div style={{ maxWidth: 640, margin: "0 auto", lineHeight: 1.7 }}>
        <Link href="/" style={{ color: GOLD, fontSize: 14, textDecoration: "none" }}>← Back to home</Link>
        <p style={{ color: GOLD, fontSize: 13, fontWeight: 700, margin: "24px 0 6px", letterSpacing: 1 }}>ACADEMIC REVIEW</p>
        <h1 style={{ fontSize: 26, margin: "0 0 6px" }}>Vertex Researchsuite comprehensive research platforms</h1>
        <p style={{ color: "#cfd8e6", fontSize: 13, margin: "0 0 24px" }}>Personal review by Prof. R. M. Adisa</p>

        <p style={{ color: "#e6ecf5", fontSize: 16 }}>
          Having personally used Vertex Researchsuite software and explored its various features, I am impressed by its functionality, user-friendliness and suitability for academic and professional research. The software has the potential to become one of the first comprehensive research platforms integrating different aspects of research methodology and data analysis into a single system.
        </p>
        <p style={{ color: "#e6ecf5", fontSize: 16 }}>
          Its versatility makes it particularly valuable to lecturers, researchers, students, non-governmental organisations (NGOs) and government agencies involved in research, monitoring and evaluation. I consider it a promising innovation capable of simplifying research processes, improving efficiency and enhancing research productivity.
        </p>
        <p style={{ color: "#e6ecf5", fontSize: 16 }}>
          I strongly recommend that academics, researchers, institutions and other research-oriented professionals explore and adopt this software to support their research activities.
        </p>

        <div style={{ borderTop: "1px solid rgba(255,255,255,0.15)", marginTop: 28, paddingTop: 14 }}>
          <p style={{ color: GOLD, fontWeight: 700, margin: 0 }}>Prof. R. M. Adisa</p>
          <p style={{ color: "#e6ecf5", fontSize: 14, margin: "2px 0 0" }}>HOD, Mass Communication</p>
          <p style={{ color: "#e6ecf5", fontSize: 14, margin: 0 }}>University of Ilorin, Nigeria</p>
        </div>

        <p style={{ color: "#8a97ab", fontSize: 12, marginTop: 24 }}>
          This is a personal academic review by Prof. Adisa. It is not an official endorsement by the University of Ilorin.
        </p>
        <Link href="/signup" style={{ display: "block", background: GOLD, color: "#333333", fontWeight: 700, padding: "14px", borderRadius: 10, textDecoration: "none", textAlign: "center", marginTop: 20 }}>Accept and Sign up</Link>
      </div>
    </div>
  );
}
