import { NextResponse } from "next/server";
import { Resend } from "resend";
import { adminDb, requireUser } from "@/lib/referralServer";

export const maxDuration = 30;

// Sends a feedback message to support. Reply-To is the sender's email.
const clean = (v: unknown, max: number) =>
  String(v || "").replace(/[\r\n]+/g, " ").trim().slice(0, max);

export async function POST(req: Request) {
  const db = adminDb();
  if (!db) return NextResponse.json({ error: "Feedback is not available." }, { status: 500 });
  const user = await requireUser(req, db);
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  const key = process.env.RESEND_API_KEY;
  if (!key) return NextResponse.json({ error: "Feedback is not available." }, { status: 500 });
  try {
    const b: any = await req.json();
    const name = clean(b && b.name, 80);
    const email = clean(b && b.email, 120);
    const message = String((b && b.message) || "").trim().slice(0, 2000);
    if (!name) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email." }, { status: 400 });
    }
    if (!message) return NextResponse.json({ error: "Please enter a message." }, { status: 400 });
    const resend = new Resend(key);
    const { error } = await resend.emails.send({
      from: "Vertex Feedback <noreply@vertex-researchsuite.com>",
      to: "support@vertex-researchsuite.com",
      replyTo: email,
      subject: "Feedback from " + name,
      text: "Name: " + name + "\nEmail: " + email + "\n\n" + message,
    });
    if (error) {
      console.error("feedback send:", String(error.message || "").slice(0, 200));
      return NextResponse.json({ error: "Could not send your feedback." }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("feedback error:", String((e && e.message) || "unknown").slice(0, 200));
    return NextResponse.json({ error: "Could not send your feedback." }, { status: 500 });
  }
}
