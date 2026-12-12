import { requireSessionAccess } from '@/lib/sessionAuth'
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
);

export async function POST(req: Request) {
  try {
    const { sessionId, fileType } = await req.json();
    const own1 = await requireSessionAccess(req, sessionId, 'quantitative_analysis_sessions')
    if (!own1.ok) return NextResponse.json({ error: own1.error }, { status: own1.status })
    if (!sessionId || !fileType) {
      return NextResponse.json({ error: "Missing sessionId or fileType" }, { status: 400 });
    }
    if (fileType !== "dataset" && fileType !== "report") {
      return NextResponse.json({ error: "fileType must be 'dataset' or 'report'" }, { status: 400 });
    }

    // Locked Vault guard: refuse files while a vault item for this session is unpaid.
    const { data: vaultRow, error: vaultErr } = await supabaseAdmin
      .from("vault_items")
      .select("status")
      .eq("feature_kind", "quant")
      .eq("session_id", sessionId)
      .maybeSingle();
    if (vaultErr) {
      return NextResponse.json({ error: "Could not check access. Please try again." }, { status: 500 });
    }
    if (vaultRow && vaultRow.status !== "paid") {
      return NextResponse.json({ error: "This output is locked. Pay the balance in your Locked Vault to download.", locked: true }, { status: 403 });
    }

    const fileName = fileType === "dataset" ? "dataset-raw.docx" : "report-full.docx";
    const path = `${sessionId}/${fileName}`;

    const { data: existing } = await supabaseAdmin.storage.from("quant-bunker").list(sessionId);
    const fileExists = existing?.some((f) => f.name === fileName);

    if (!fileExists) {
      return NextResponse.json({ error: "File not ready yet", notReady: true }, { status: 404 });
    }

    const { data, error } = await supabaseAdmin.storage
      .from("quant-bunker")
      .createSignedUrl(path, 300);

    if (error || !data) {
      return NextResponse.json({ error: "Could not create download link" }, { status: 500 });
    }

    return NextResponse.json({ success: true, url: data.signedUrl });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Failed to get download URL" }, { status: 500 });
  }
}
