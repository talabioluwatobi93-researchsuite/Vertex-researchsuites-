"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from '@/lib/supabase';
import { CITATION_STYLES } from "@/lib/citationStyles";
import { parseProposal, linkify } from "@/lib/proposalFormat";
import { proposalToDocxBlob, triggerDownload, safeFileName } from "@/lib/proposalDocx";
import { assembleProposal } from "@/lib/proposalAssemble";
import { isTemplateProposal, parseProposalText } from "@/lib/proposalTextReader";
import { proposalToDocxBlobV2 } from "@/lib/proposalDocxV2";


const GOLD = "#D4AF37";
const DARK = "#333333";
const MUTED = "#555555";
const BG = "#F9F9F9";
const BORDER = "#EEEEEE";

type TopicPreview = { title: string; summary: string; raw: string };

function parseTopics(text: string): TopicPreview[] {
  const chunks = text.split(/-{5,}/).map((c) => c.trim()).filter(Boolean);
  return chunks.map((chunk) => {
    const titleMatch = chunk.match(/Topic\s*\d+:\s*(.+)/i);
    const title = titleMatch ? titleMatch[1].trim() : chunk.split("\n")[0];
    const summary = chunk.replace(/Topic\s*\d+:\s*.+/i, "").trim();
    return { title, summary, raw: chunk };
  });
}

type ProposalDoc = { title: string; text: string };

function Runs({ text }: { text: string }) {
  return (
    <>
      {linkify(text).map((r, k) =>
        r.href ? (
          <a key={k} href={r.href} target="_blank" rel="noopener noreferrer" style={{ color: "#1D6FB8", wordBreak: "break-all" }}>
            {r.text}
          </a>
        ) : (
          <span key={k}>{r.text}</span>
        )
      )}
    </>
  );
}

function problemLabel(category: string) {
  if (category === "student") return "What problem are you trying to solve in your course or project?";
  if (category === "researcher") return "What research problem or gap are you trying to address?";
  if (category === "professional") return "What workplace or industry challenge are you trying to solve?";
  return "What problem or challenge are you trying to solve?";
}

async function jobFetch(url: string, init: RequestInit): Promise<Response> {
  const h: Record<string, string> = { ...((init.headers as Record<string, string>) || {}) };
  try {
    const { data: sess } = await supabase.auth.getSession();
    const token = sess?.session?.access_token;
    if (token) h['Authorization'] = 'Bearer ' + token;
  } catch {}
  try {
    const j = new URLSearchParams(window.location.search).get('job') || '';
    if (j) h['X-Job-Id'] = j;
  } catch {}
  return fetch(url, { ...init, headers: h });
}

type Stage = "loading" | "fee-confirm" | "select-type" | "pure-form" | "applied-form" | "results";

export default function NewProposal() {
  const router = useRouter();

  const [userId, setUserId] = useState("");
  const [userCategory, setUserCategory] = useState("");

  const [stage, setStage] = useState<Stage>("loading");
  const [researchType, setResearchType] = useState<"pure" | "applied" | "">("");

  const [institution, setInstitution] = useState("");
  const [course, setCourse] = useState("");
  const [department, setDepartment] = useState("");
  const [interest, setInterest] = useState("");
  const [sequence, setSequence] = useState("");
  const [problemStatement, setProblemStatement] = useState("");

  const [previewPrice, setPreviewPrice] = useState(0);
  const [fullPrice, setFullPrice] = useState(0);
  const [payingFee, setPayingFee] = useState(false);

  const [loading, setLoading] = useState(false);
  const [topics, setTopics] = useState<TopicPreview[]>([]);
  const [errorMsg, setErrorMsg] = useState("");

  const [selectedTopic, setSelectedTopic] = useState<TopicPreview | null>(null);
  const [showFullConfirm, setShowFullConfirm] = useState(false);
  const [generatingFull, setGeneratingFull] = useState(false);
  const [fullProposal, setFullProposal] = useState("");
  const [proposals, setProposals] = useState<ProposalDoc[]>([]);
  const [progressMsg, setProgressMsg] = useState("");
  const [citationStyle, setCitationStyle] = useState("APA7");
  const [pf, setPf] = useState({ name: "", matric: "", faculty: "", supervisor: "", degree: "B.Sc.", group: "", studyType: "quantitative" });

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);
      setUserCategory((user.user_metadata as any)?.account_type || "");

      try {
        const { data: previewData } = await supabase
          .from("feature_pricing")
          .select("price")
          .eq("feature_name", "research_topics")
          .single();
        const price = previewData?.price ?? 0;
        setPreviewPrice(price);

        const { data: fullData } = await supabase
          .from("feature_pricing")
          .select("price")
          .eq("feature_name", "research_proposal_full")
          .single();
        setFullPrice(fullData?.price ?? 0);

        setStage("select-type");
      } catch {
        setPreviewPrice(0);
        setFullPrice(0);
        setStage("select-type");
      }
    };
    init();
  }, []);

  const handleAcceptFee = async () => {
    setPayingFee(true);
    setErrorMsg("");
    try {
      const { data: wallet } = await supabase.from("wallets").select("balance").eq("id", userId).single();
      const balance = wallet?.balance ?? 0;

      if (balance < previewPrice) {
        setErrorMsg("Your balance is not enough, kindly top up.");
        setPayingFee(false);
        return;
      }

      const chargeOut: any = Number(previewPrice) > 0 ? await supabase.rpc('charge_feature', { p_description: 'Research Topics Preview', p_amount: previewPrice }) : { data: { ok: true }, error: null }
    const deductError = (chargeOut.error || !chargeOut.data || chargeOut.data.error) ? true : null

      if (deductError) {
        setErrorMsg("Could not process payment. Please try again.");
        setPayingFee(false);
        return;
      }
      if (Number(previewPrice) > 0) alert("Purchase successful. Please visit the Purchase History feature to access your receipt.");

      setStage("select-type");
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    }
    setPayingFee(false);
  };

  const handleRejectFee = () => router.push("/dashboard");

  useEffect(() => {
    (async () => {
      try {
        const { data: u } = await supabase.auth.getUser();
        const uid = u && u.user ? u.user.id : null;
        if (!uid) return;
        const since = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
        const { data: rows } = await supabase.from("bunker_items").select("content_reference").eq("user_id", uid).eq("item_type", "research_topics").like("item_name", "[Auto-saved]%").gte("created_at", since).order("created_at", { ascending: false }).limit(1);
        const raw = rows && rows[0] ? (rows[0] as any).content_reference : null;
        if (!raw) return;
        const d: any = JSON.parse(raw);
        if (!d || !d.topics) return;
        const t = parseTopics(d.topics);
        if (!t.length) return;
        setInstitution((d.institution || "") as any); setCourse((d.course || "") as any); setDepartment((d.department || "") as any); setInterest((d.interest || "") as any); setSequence((d.sequence || "") as any); setResearchType((d.researchType || "") as any); setProblemStatement((d.problemStatement || "") as any); setUserCategory((d.userCategory || "") as any);
        setTopics(t);
        setStage("results");
      } catch {}
    })();
  }, []);

  const handleSelectPure = () => { setResearchType("pure"); setStage("pure-form"); };
  const handleSelectApplied = () => { setResearchType("applied"); setStage("applied-form"); };

  const canGeneratePure = institution && course && department;
  const canGenerateApplied = institution && course && department && problemStatement;

  const handleGenerateTopics = async () => {
    setTopics([]);
    setSelectedTopic(null);
    setFullProposal("");
    setSavedMsg("");
    setErrorMsg("");
    setLoading(true);

    try {
      const res = await jobFetch("/api/generate-topics", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ institution, course, department, researchType, interest, sequence, problemStatement, userCategory }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg([401, 402, 403].includes(res.status) ? String(data.error || "Please accept the package first.") : "Could not generate topics. Please try again.");
        setLoading(false);
        return;
      }
      setTopics(parseTopics(data.topics));
      void (async () => { try { await supabase.from("bunker_items").insert({ user_id: userId, item_type: "research_topics", item_name: "[Auto-saved] Research topics", content_reference: JSON.stringify({ topics: data.topics, institution: institution, course: course, department: department, interest: interest, sequence: sequence, researchType: researchType, problemStatement: problemStatement, userCategory: userCategory }) }); } catch {} })();
      setStage("results");
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
    }
    setLoading(false);
  };

  const handleChooseTopic = (topic: TopicPreview) => {
    setSelectedTopic(topic);
    setErrorMsg("");
    setShowFullConfirm(true);
  };

  const handleAcceptFull = async () => {
    if (!selectedTopic) return;
    setShowFullConfirm(false);
    setErrorMsg("");
    setGeneratingFull(true);

    try {
      const { data: wallet } = await supabase.from("wallets").select("balance").eq("id", userId).single();
      const balance = wallet?.balance ?? 0;

      if (balance < fullPrice) {
        setErrorMsg("Your balance is not enough, kindly top up.");
        setGeneratingFull(false);
        return;
      }

      const chargeOut: any = Number(fullPrice) > 0 ? await supabase.rpc('charge_feature', { p_description: 'Full Proposal', p_amount: fullPrice }) : { data: { ok: true }, error: null }
    const deductError = (chargeOut.error || !chargeOut.data || chargeOut.data.error) ? true : null

      if (deductError) {
        setErrorMsg("Could not process payment. Please try again.");
        setGeneratingFull(false);
        return;
      }
      if (Number(fullPrice) > 0) alert("Purchase successful. Please visit the Purchase History feature to access your receipt.");

      await handleGenerateFullProposal(selectedTopic);
    } catch {
      setErrorMsg("Something went wrong. Please try again.");
      setGeneratingFull(false);
    }
  };

  const downloadDoc = async (d: ProposalDoc) => {
    try {
      const blob = isTemplateProposal(d.text) ? await (async () => { const t = parseProposalText(d.text); return proposalToDocxBlobV2(t.cover, t.blocks); })() : await proposalToDocxBlob(d.text);
      triggerDownload(blob, `${safeFileName(d.title)}.docx`);
    } catch {
      setErrorMsg("Could not prepare the Word file. Tap the Download button on that proposal to try again.");
    }
  };

  const saveProposalsToBunker = async (docs: ProposalDoc[]) => {
    if (!docs.length) return;
    setSaving(true);
    setSavedMsg("");
    try {
      const { error } = await supabase.from("bunker_items").insert(
        docs.map((d) => ({
          user_id: userId,
          item_type: "proposal",
          item_name: `${course} Proposal — ${d.title}`,
          content_reference: d.text,
        }))
      );
      setSavedMsg(error ? "Could not save to Bunker. Please try again." : "Saved to My Bunker successfully!");
    } catch {
      setSavedMsg("Something went wrong. Please try again.");
    }
    setSaving(false);
  };

  const FEEDBACK_FALLBACK =
    "10. Supervisor-Style Feedback\nSupervisor feedback could not be generated for this proposal. Please generate again.";

  const handleGenerateFullProposal = async (_topic: TopicPreview) => {
    const list = [_topic];
    setGeneratingFull(true);
    setSavedMsg("");
    setErrorMsg("");
    setProposals([]);
    setFullProposal("generating"); // opens the results area while the proposals are written
    const done: ProposalDoc[] = [];
    let failed = 0;
    for (let i = 0; i < list.length; i++) {
      setProgressMsg("Writing your proposal...");
      try {
        const base = {
          institution, course, department, interest, sequence,
          researchType, problemStatement, chosenTopic: list[i].raw, citationStyle,
          studyType: pf.studyType,
        };
        const post = async (extra: any) => {
          const r = await jobFetch("/api/generate-proposal-v2", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...base, ...extra }),
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || "request failed");
          return j;
        };
        const A = await post({ part: "A" });
        let fill: Record<string, string> = { ...A.fill };
        try {
          const Bj = await post({ part: "B", rawRefs: A.rawRefs, delivered: true });
          fill = { ...fill, ...Bj.fill };
        } catch {}
        const data = { topicTitle: A.topicTitle as string };
        const build = (feedback: string) => assembleProposal({
          cover: {
            title: A.topicTitle, name: pf.name.trim(), matric: pf.matric.trim(), department, faculty: pf.faculty.trim(),
            university: institution, degree: pf.degree, course, supervisor: pf.supervisor.trim(),
            monthYear: new Date().toLocaleString("en-GB", { month: "long", year: "numeric" }),
          },
          type: pf.studyType as any,
          department,
          N: A.N,
          population: pf.group.trim() || A.population,
          style: A.citationStyle,
          tests: ["Pearson correlation", "regression"],
          fill,
          refs: (A.refs || []).map((x: any) => x.text),
          feedback,
        });
        let text: string = build("");
        try {
          const Cj = await post({ part: "C", draft: text, delivered: true });
          if (Cj.feedback) text = build(Cj.feedback);
        } catch {}
        const doc: ProposalDoc = { title: data.topicTitle || list[i].title, text };
        done.push(doc);
        setProposals([...done]);
        await downloadDoc(doc);
        await new Promise((r) => setTimeout(r, 400));
      } catch {
        failed++;
      }
    }
    setProgressMsg("");
    if (done.length === 0) {
      setFullProposal("");
      setErrorMsg("Something went wrong generating the full proposals. Please try again.");
    } else {
      setFullProposal(done.map((d) => d.text).join("\n\n----------\n\n"));
      if (failed > 0) setErrorMsg(`${failed} of ${list.length} proposals could not be generated.`);
      await saveProposalsToBunker(done);
      if (failed === 0) {
        try { await jobFetch("/api/generate-proposal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "finish" }) }); } catch {}
      }
    }
    setGeneratingFull(false);
  };

  const handleSaveToBunker = async () => {
    setSaving(true);
    setSavedMsg("");
    try {
      const itemName = selectedTopic
        ? `${course} Proposal — ${selectedTopic.title}`
        : `${course} Research Topics — ${institution}`;
      const content = fullProposal || topics.map((t) => t.raw).join("\n\n----------\n\n");

      const { error } = await supabase.from("bunker_items").insert({
        user_id: userId,
        item_type: selectedTopic ? "proposal" : "research_topics",
        item_name: itemName,
        content_reference: content,
      });

      setSavedMsg(error ? "Could not save to Bunker. Please try again." : "Saved to My Bunker successfully!");
    } catch {
      setSavedMsg("Something went wrong. Please try again.");
    }
    setSaving(false);
  };

  const inputStyle = {
    width: "100%", padding: "12px 14px", borderRadius: "10px", border: "1px solid #DDDDDD",
    fontSize: "14px", color: "#333333", marginBottom: "14px", boxSizing: "border-box" as const,
  };
  const labelStyle = { fontSize: "13px", fontWeight: 600, color: "#333333", marginBottom: "6px", display: "block" as const };

  const citationSelect = (
    <div>
      <label style={labelStyle}>Citation Style (applies to your proposals)</label>
      <select value={citationStyle} onChange={(e) => setCitationStyle(e.target.value)} style={inputStyle}>
        {CITATION_STYLES.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>
    </div>
  );

  if (stage === "loading") {
    return (
      <div style={{ minHeight: "100vh", background: BG, display: "flex", alignItems: "center", justifyContent: "center", color: MUTED, fontSize: 14 }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: BG, minHeight: "100vh", padding: "24px 20px" }}>
      <h1 style={{ color: DARK, fontSize: "20px", fontWeight: 700, marginBottom: "20px" }}>
        Get Research Topics & Proposals
      </h1>

      {stage === "fee-confirm" && (
        <div style={{ backgroundColor: "#ffffff", borderRadius: "16px", padding: "20px", border: `1px solid ${BORDER}` }}>
          <p style={{ color: DARK, fontSize: 16, fontWeight: 700, marginBottom: "8px" }}>Confirm Payment</p>
          <p style={{ color: MUTED, fontSize: 14, marginBottom: "20px" }}>
            ₦{previewPrice} will be deducted from your wallet to use this feature. Do you want to proceed?
          </p>
          {errorMsg && <p style={{ color: "#C0392B", fontSize: 13, marginBottom: "12px" }}>{errorMsg}</p>}
          <div style={{ display: "flex", gap: "10px" }}>
            <button onClick={handleRejectFee} style={{ flex: 1, backgroundColor: "#EEEEEE", color: DARK, border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}>Cancel</button>
            <button onClick={handleAcceptFee} disabled={payingFee} style={{ flex: 1, backgroundColor: GOLD, color: DARK, border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}>
              {payingFee ? "Processing..." : "Accept & Continue"}
            </button>
          </div>
        </div>
      )}

      {stage === "select-type" && (
        <div>
          <p style={{ color: MUTED, fontSize: 14, marginBottom: "16px" }}>What kind of research topic are you intending?</p>
          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            <button onClick={handleSelectPure} style={{ textAlign: "left", backgroundColor: "#ffffff", border: `1px solid ${BORDER}`, borderRadius: "16px", padding: "18px 20px", cursor: "pointer" }}>
              <p style={{ color: DARK, fontSize: 15, fontWeight: 700, marginBottom: "6px" }}>Pure (Basic) Research</p>
              <p style={{ color: MUTED, fontSize: 13, lineHeight: 1.5 }}>Focused on generating new knowledge or theory, not tied to solving a specific practical problem.</p>
            </button>
            <button onClick={handleSelectApplied} style={{ textAlign: "left", backgroundColor: "#ffffff", border: `1px solid ${BORDER}`, borderRadius: "16px", padding: "18px 20px", cursor: "pointer" }}>
              <p style={{ color: DARK, fontSize: 15, fontWeight: 700, marginBottom: "6px" }}>Applied Research</p>
              <p style={{ color: MUTED, fontSize: 13, lineHeight: 1.5 }}>Focused on solving a specific, real-world problem or challenge.</p>
            </button>
          </div>
        </div>
      )}

      {stage === "pure-form" && (
        <div style={{ backgroundColor: "#ffffff", padding: "20px", borderRadius: "16px", border: `1px solid ${BORDER}` }}>
          <label style={labelStyle}>Institution</label>
          <input style={inputStyle} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. University of Lagos" />
          <label style={labelStyle}>Course of Study</label>
          <input style={inputStyle} value={course} onChange={(e) => setCourse(e.target.value)} placeholder="e.g. Computer Science" />
          <label style={labelStyle}>Department</label>
          <input style={inputStyle} value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Physical Sciences" />
          <label style={labelStyle}>Research Interest (optional)</label>
          <input style={inputStyle} value={interest} onChange={(e) => setInterest(e.target.value)} placeholder="e.g. Renewable energy, maternal health" />
          <label style={labelStyle}>Specific Focus (optional)</label>
          <input style={inputStyle} value={sequence} onChange={(e) => setSequence(e.target.value)} placeholder="e.g. Artificial Intelligence, Renewable Energy" />
          {errorMsg && <p style={{ color: "#C0392B", fontSize: 13, marginBottom: "12px" }}>{errorMsg}</p>}
          {citationSelect}
            <button onClick={handleGenerateTopics} disabled={loading || topics.length > 0 || !canGeneratePure} style={{ width: "100%", backgroundColor: GOLD, color: "#333333", border: "none", borderRadius: "10px", padding: "14px", fontSize: "14px", fontWeight: 700, cursor: "pointer", marginTop: "8px" }}>
            {loading ? "Generating your topics..." : "Generate 5 Topics"}
          </button>
        </div>
      )}

      {stage === "applied-form" && (
        <div style={{ backgroundColor: "#ffffff", padding: "20px", borderRadius: "16px", border: `1px solid ${BORDER}` }}>
          <label style={labelStyle}>Institution / Organization</label>
          <input style={inputStyle} value={institution} onChange={(e) => setInstitution(e.target.value)} placeholder="e.g. University of Lagos, or your company" />
          <label style={labelStyle}>Course / Field of Study</label>
          <input style={inputStyle} value={course} onChange={(e) => setCourse(e.target.value)} placeholder="e.g. Computer Science" />
          <label style={labelStyle}>Department / Specialization</label>
          <input style={inputStyle} value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="e.g. Physical Sciences" />
          <label style={labelStyle}>{problemLabel(userCategory)}</label>
          <textarea style={{ ...inputStyle, minHeight: "90px", resize: "vertical" as const }} value={problemStatement} onChange={(e) => setProblemStatement(e.target.value)} placeholder="Describe the specific problem or challenge you want your research to address" />
          {errorMsg && <p style={{ color: "#C0392B", fontSize: 13, marginBottom: "12px" }}>{errorMsg}</p>}
          {citationSelect}
            <button onClick={handleGenerateTopics} disabled={loading || topics.length > 0 || !canGenerateApplied} style={{ width: "100%", backgroundColor: GOLD, color: "#333333", border: "none", borderRadius: "10px", padding: "14px", fontSize: "14px", fontWeight: 700, cursor: "pointer", marginTop: "8px" }}>
            {loading ? "Generating your topics..." : "Generate 5 Topics"}
          </button>
        </div>
      )}

      {stage === "results" && !fullProposal && (
        <div>
          {topics.length > 0 && (
            <div style={{ marginTop: "16px" }}>
          <p style={{ color: "#C0392B", fontSize: "13px", fontWeight: 700, marginBottom: "12px" }}>Please ensure you access and get all full proposals before leaving the feature.</p>
              {topics.map((topic, i) => (
                <div key={i} style={{ backgroundColor: "#ffffff", borderRadius: "16px", padding: "18px", border: `1px solid ${BORDER}`, marginBottom: "12px" }}>
                  <p style={{ fontSize: "15px", fontWeight: 700, color: "#333333", marginBottom: "8px" }}>{topic.title}</p>
                  <p style={{ fontSize: "13px", color: "#555555", lineHeight: "1.6", marginBottom: "14px" }}>{topic.summary}</p>
                  <button onClick={() => handleChooseTopic(topic)} disabled={generatingFull} style={{ backgroundColor: "#333333", color: "#ffffff", border: "none", borderRadius: "10px", padding: "10px 16px", fontSize: "13px", fontWeight: 700, cursor: "pointer" }}>
                    {generatingFull && selectedTopic?.title === topic.title ? "Generating full proposal..." : "Get Full Proposal"}
                  </button>
                </div>
              ))}
            </div>
          )}
          {errorMsg && <p style={{ color: "#C0392B", fontSize: 13, marginTop: "8px" }}>{errorMsg}</p>}
          
        </div>
      )}

      {fullProposal && (
          <div style={{ marginTop: "16px", paddingBottom: "130px" }}>
            <button
              onClick={() => { setFullProposal(""); setProposals([]); setSelectedTopic(null); setSavedMsg(""); setErrorMsg(""); }}
              disabled={generatingFull}
              style={{ backgroundColor: "transparent", color: "#333333", border: "1px solid #DDDDDD", borderRadius: "10px", padding: "10px 16px", fontSize: "13px", fontWeight: 700, cursor: "pointer", marginBottom: "14px" }}
            >
              ← Back to Topics
            </button>
            {generatingFull && (
              <p style={{ color: MUTED, fontSize: "14px", lineHeight: 1.6, marginBottom: "12px" }}>
                {progressMsg || "Preparing..."} Each proposal downloads automatically when it is ready. Please keep this page open.
              </p>
            )}
            {errorMsg && <p style={{ color: "#C0392B", fontSize: 13, marginBottom: "12px" }}>{errorMsg}</p>}
            {proposals.map((p, i) => {
              const parsed = parseProposal(p.text);
              return (
                <div key={i} style={{ backgroundColor: "#ffffff", borderRadius: "16px", padding: "20px", border: `1px solid ${BORDER}`, marginBottom: "16px" }}>
                  <p style={{ fontSize: "17px", fontWeight: 700, color: DARK, lineHeight: 1.4, margin: "0 0 14px" }}>{parsed.title}</p>
                  {parsed.blocks.map((b, j) =>
                    b.kind === "heading" ? (
                      <p key={j} style={{ fontSize: "15px", fontWeight: 700, color: DARK, margin: "22px 0 8px" }}>{b.text}</p>
                    ) : (
                      <p key={j} style={{ fontSize: "14px", lineHeight: 1.7, color: DARK, margin: "0 0 10px" }}>
                        {b.label && <strong>{b.label}: </strong>}
                        <Runs text={b.text} />
                      </p>
                    )
                  )}
                  <button
                    onClick={() => downloadDoc(p)}
                    style={{ marginTop: "12px", backgroundColor: "#333333", color: "#ffffff", border: "none", borderRadius: "10px", padding: "10px 16px", fontSize: "13px", fontWeight: 700, cursor: "pointer" }}
                  >
                    Download Word file
                  </button>
                </div>
              );
            })}
            {!generatingFull && proposals.length > 0 && (
              <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, backgroundColor: "#ffffff", borderTop: `1px solid ${BORDER}`, padding: "10px 16px calc(10px + env(safe-area-inset-bottom))", zIndex: 50, boxSizing: "border-box" }}>
                {savedMsg && (
                  <p style={{ color: savedMsg.includes("successfully") ? "#1D8A4C" : "#C0392B", fontSize: "13px", fontWeight: 600, margin: "0 0 8px", textAlign: "center" }}>{savedMsg}</p>
                )}
                <div style={{ display: "flex", gap: "10px" }}>
                  <button
                    onClick={() => saveProposalsToBunker(proposals)}
                    disabled={saving}
                    style={{ flex: 1, backgroundColor: GOLD, color: "#333333", border: "none", borderRadius: "10px", padding: "13px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}
                  >
                    {saving ? "Saving..." : "Save to My Bunker"}
                  </button>
                  <button
                    onClick={async () => {
                      for (const d of proposals) {
                        await downloadDoc(d);
                        await new Promise((r) => setTimeout(r, 400));
                      }
                    }}
                    style={{ flex: 1, backgroundColor: "#333333", color: "#ffffff", border: "none", borderRadius: "10px", padding: "13px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}
                  >
                    Export as Word
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {showFullConfirm && (
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", zIndex: 100 }}>
          <div style={{ backgroundColor: "#ffffff", borderRadius: "18px", padding: "24px", maxWidth: "340px", maxHeight: "90vh", overflowY: "auto", width: "100%", textAlign: "center" }}>
            <p style={{ color: "#333333", fontSize: 16, fontWeight: 700, marginBottom: "8px" }}>{Number(fullPrice) > 0 ? "Confirm Payment" : "Your proposal details"}</p>
{Number(fullPrice) > 0 ? (<p style={{ color: "#555555", fontSize: 14, marginBottom: "20px" }}>₦{fullPrice} will be deducted from your wallet to generate the full proposal. Do you want to proceed?</p>) : (<p style={{ color: "#555555", fontSize: 14, marginBottom: "14px" }}>Your first full proposal is free. Fill in these details for the cover page.</p>)}
            {[["name", "Full name"], ["matric", "Matric number"], ["faculty", "Faculty"], ["supervisor", "Supervisor"], ["group", "Population group (optional)"]].map(([k, label]) => (
              <input key={k} value={(pf as any)[k]} onChange={(e) => setPf((q) => ({ ...q, [k]: e.target.value }))} placeholder={label} style={{ width: "100%", boxSizing: "border-box", padding: "10px", marginBottom: "8px", border: "1px solid #CCCCCC", borderRadius: "8px", fontSize: 14, color: "#333333", backgroundColor: "#FFFFFF" }} />
            ))}
            <select value={pf.degree} onChange={(e) => setPf((q) => ({ ...q, degree: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px", marginBottom: "8px", border: "1px solid #CCCCCC", borderRadius: "8px", fontSize: 14, color: "#333333", backgroundColor: "#FFFFFF" }}>
              <option value="B.Sc.">B.Sc.</option>
              <option value="B.A.">B.A.</option>
            </select>
            <select value={pf.studyType} onChange={(e) => setPf((q) => ({ ...q, studyType: e.target.value }))} style={{ width: "100%", boxSizing: "border-box", padding: "10px", marginBottom: "8px", border: "1px solid #CCCCCC", borderRadius: "8px", fontSize: 14, color: "#333333", backgroundColor: "#FFFFFF" }}>
              <option value="quantitative">Quantitative</option>
              <option value="qualitative">Qualitative</option>
              <option value="mixed">Mixed</option>
            </select>

            <div style={{ display: "flex", gap: "10px" }}>
              <button onClick={() => setShowFullConfirm(false)} style={{ flex: 1, backgroundColor: "#EEEEEE", color: "#333333", border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}>Reject</button>
              <button onClick={handleAcceptFull} disabled={!(pf.name.trim() && pf.matric.trim() && pf.faculty.trim() && pf.supervisor.trim())} style={{ flex: 1, backgroundColor: "#D4AF37", color: "#333333", border: "none", borderRadius: "10px", padding: "12px", fontSize: "14px", fontWeight: 700, cursor: "pointer" }}>Accept</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
