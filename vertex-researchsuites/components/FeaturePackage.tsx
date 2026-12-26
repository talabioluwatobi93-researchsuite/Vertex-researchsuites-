"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { supabase } from '@/lib/supabase';


const GOLD = "#D4AF37";
const DARK = "#333333";
const MUTED = "#777777";
const BORDER = "#EEEEEE";

type Props = {
  chargeFeature?: string;
  chargeDescription?: string;
  title: string;
  intro?: string;
  items: string[];
  featureKey: string;
  nextHref: string;
  rates?: { label: string; key: string }[];
};

export default function FeaturePackage({ title, intro, items, featureKey, nextHref, chargeFeature, chargeDescription, rates }: Props) {
  const [paying, setPaying] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const MANUALS: Record<string, string> = {
    "/proposals/pricing": "research-topics-proposals.pdf",
    "/pilot-study/pricing": "Pilot_Study_Reliability_Test_User_Manual_SHORT.pdf",
    "/report-restyle/pricing": "Restyle_Your_Report_User_Manual.pdf",
    "/data-cleaning/pricing": "Quantitative_Data_Cleaning_User_Manual.pdf",
    "/qualitative-analysis/pricing": "Qualitative_Data_Analysis_User_Manual.pdf",
    "/quantitative-analysis/pricing": "Quantitative_Data_Analysis_User_Manual.pdf",
    "/voice-transcription/pricing": "Voice_Transcription_Analysis_User_Manual.pdf",
  };
  const manual = MANUALS[pathname || ""] ? "/manuals/" + MANUALS[pathname || ""] : null;
  const [price, setPrice] = useState<number | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [freeAvail, setFreeAvail] = useState(false);
  const [error, setError] = useState("");
  const [rateRows, setRateRows] = useState<{ label: string; price: number }[] | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!user) {
          router.replace("/login");
          return;
        }
        const { data: p, error: pe } = await supabase
          .from("feature_pricing")
          .select("price")
          .eq("feature_name", featureKey)
          .maybeSingle();
        if (pe) throw pe;
        if (rates && rates.length) {
          const { data: rr, error: re } = await supabase.from("feature_pricing").select("feature_name, price").in("feature_name", rates.map((r) => r.key));
          if (re) throw re;
          const rows = rates.map((r) => { const f: any = (rr || []).find((x: any) => x.feature_name === r.key); return f ? { label: r.label, price: Number(f.price) } : null; });
          if (rows.some((x) => !x)) throw new Error("rates");
          if (active) setRateRows(rows as { label: string; price: number }[]);
        }
        const { data: w } = await supabase.from("wallets").select("balance").eq("id", user.id).maybeSingle();
        if (!active) return;
        setPrice(Number(p?.price ?? 0));
        setBalance(Number(w?.balance ?? 0));
          if (featureKey === "research_topics") { try { const { data: fa } = await supabase.rpc("free_use_available", { p_feature: featureKey }); if (active) setFreeAvail(fa === true); } catch {} } try { const { data: ga } = await supabase.rpc("grant_available", { p_feature: featureKey }); if (active && ga === true) setFreeAvail(true); } catch {}
      } catch {
        if (active) setError("Could not load pricing. Please refresh.");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [featureKey, router]);

  async function accept() {
    if (featureKey === "data_cleaning") {
      const { data: free }: any = await supabase.rpc("claim_free_cleaning");
      if (free) { router.replace(nextHref + "?job=" + free); return; }
    }
    if (!chargeFeature || !price || price <= 0) {
      router.replace(nextHref);
      return;
    }
    if (paying) return;
    setPaying(true);
    setError("");
    try {
      const { data, error: rpcError } = await supabase.rpc("start_paid_job", {
        p_feature: chargeFeature,
        p_description: chargeDescription || title,
      });
      const d: any = data;
      const msg = String((rpcError && rpcError.message) || (d && d.error) || "");
      if (rpcError || !d || d.ok === false) {
        setError(msg.indexOf("insufficient") !== -1 ? "Your balance is not enough. Please top up." : "Could not process payment. Please try again.");
        setPaying(false);
        return;
      }
      const jid = d.job_id;
      if (Number(price) > 0 && !d.free_use) alert("Purchase successful. Please visit the Purchase History feature to access your receipt.");
      router.replace(jid ? nextHref + "?job=" + encodeURIComponent(String(jid)) : nextHref);
    } catch {
      setError("Something went wrong. Please try again.");
      setPaying(false);
    }
  }

  const ready = price !== null && balance !== null && (!rates || rateRows !== null);
  const enough = ready && (freeAvail || price === 0 || (balance as number) >= (price as number));

  return (
    <div style={{ backgroundColor: "#F9F9F9", minHeight: "100vh", padding: 20 }}>
      <div style={{ maxWidth: 520, margin: "40px auto 0" }}>
        <div style={{ background: "#FFFFFF", border: "1px solid " + BORDER, borderRadius: 14, padding: 22 }}>
          <h1 style={{ color: DARK, fontSize: 22, fontWeight: 700, margin: 0 }}>{title}</h1>
          {intro ? <p style={{ color: MUTED, fontSize: 14, marginTop: 8 }}>{intro}</p> : null}

          <div style={{ color: DARK, fontSize: 15, fontWeight: 600, marginTop: 18 }}>What you get</div>
          <ul style={{ color: DARK, fontSize: 14, paddingLeft: 18, marginTop: 8, lineHeight: 1.6 }}>
            {items.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>

          <div style={{ borderTop: "1px solid " + BORDER, marginTop: 16, paddingTop: 14 }}>
            <div style={{ color: MUTED, fontSize: 13 }}>Price</div>
            <div style={{ color: DARK, fontSize: 26, fontWeight: 700 }}>
              {!ready ? "Loading..." : rateRows ? <>{rateRows.map((r, i) => <div key={i} style={{ fontSize: 16 }}>{r.label}: {"\u20A6"}{r.price.toLocaleString()} per minute</div>)}</> : price === 0 ? "Free" : <>{"\u20A6"}{(price as number).toLocaleString()}</>}
            </div>
            {ready && (price as number) > 0 ? (
              <div style={{ color: MUTED, fontSize: 13, marginTop: 4 }}>
                Your balance: {"\u20A6"}{(balance as number).toLocaleString()}
              </div>
            ) : null}
          </div>

          {error ? <p style={{ color: "#C0392B", fontSize: 14, marginTop: 12 }}>{error}</p> : null}

          {ready && freeAvail ? (<p style={{ color: DARK, fontSize: 14, fontWeight: 600, marginTop: 12 }}>Your first proposal is free. Tap Accept and continue.</p>) : null}

              {ready && !enough ? (
            <p style={{ color: "#C0392B", fontSize: 14, marginTop: 12 }}>
              Your balance is not enough. <Link href="/dashboard" style={{ color: DARK, fontWeight: 600 }}>Go to dashboard to top up</Link>
            </p>
          ) : null}

          <button
            onClick={accept}
            disabled={!ready || !enough || paying}
            style={{
              width: "100%",
              marginTop: 16,
              padding: "12px 0",
              borderRadius: 10,
              border: "none",
              background: !ready || !enough ? "#CCCCCC" : GOLD,
              color: "#FFFFFF",
              fontSize: 15,
              fontWeight: 700,
              cursor: !ready || !enough ? "not-allowed" : "pointer",
            }}
          >
            {paying ? "Please wait..." : "Accept and continue"}
          </button>
          {manual ? (
            <a href={manual} target="_blank" rel="noopener noreferrer" style={{ display: "block", textAlign: "center", marginTop: 12, padding: "12px 0", borderRadius: 10, border: "1px solid " + GOLD, color: DARK, fontSize: 14, fontWeight: 700, textDecoration: "none" }}>How to use this feature (PDF)</a>
          ) : null}
        </div>
      </div>
    </div>
  );
}
