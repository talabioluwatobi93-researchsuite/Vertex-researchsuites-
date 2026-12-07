import { requireLogin } from '@/lib/sessionAuth'
import { adminDb, requireUser } from '@/lib/serverDb'
const ID_RE = /^[A-Za-z0-9_-]{1,100}$/
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { callVoiceInterpretChain } from "@/lib/openrouter"

export async function POST(req: NextRequest) {
  try {
    const login1 = await requireLogin(req)
    if (!login1.ok) return NextResponse.json({ error: login1.error }, { status: login1.status })
    const body = await req.json().catch(() => null);
      const transcript = body && body.transcript;
      const sessionId = body && body.sessionId;
      if (typeof transcript !== 'string' || typeof sessionId !== 'string' || !ID_RE.test(sessionId)) {
        return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
      }
      const db = adminDb();
      if (!db) return NextResponse.json({ error: 'Service is not configured.' }, { status: 500 });
      const user = await requireUser(req, db);
      if (!user) return NextResponse.json({ error: 'Please sign in again.' }, { status: 401 });
      const { data: ses } = await db.from('voice_transcription_sessions').select('id, user_id, job_id').eq('id', sessionId).maybeSingle();
      if (!ses || ses.user_id !== user.id || !ses.job_id) {
        return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
      }
      const { data: job } = await db.from('feature_jobs').select('amount').eq('id', ses.job_id).maybeSingle();
      if (!job) return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
      if (!(Number(job.amount) > 0)) {
        return NextResponse.json({ error: 'Interpretive notes are not included in the free 5-minute transcription.' }, { status: 403 });
      }

    const prompt = `You are an experienced qualitative research analyst. Below is a raw interview transcript. Produce detailed interpretive notes for academic qualitative analysis. Identify:
1. Key themes with supporting quotes (verbatim from the transcript)
2. Notable contradictions or tensions in what the interviewee said
3. Emotional tone/emphasis where evident from word choice
4. Any gaps or points that would benefit from follow-up

Do not omit any theme present in the transcript, however minor. Write in clear, professional academic English.

Transcript:
${transcript}`;

    let notes: string
    try {
      const result = await callVoiceInterpretChain(prompt)
      notes = result.content
    } catch (err: any) {
      return NextResponse.json({ notes: err.message || "Something went wrong generating interpretive notes. Please try again." }, { status: 500 });
    }

    return NextResponse.json({ notes });
  } catch {
    return NextResponse.json({ notes: "Something went wrong generating interpretive notes. Please try again." }, { status: 500 });
  }
}
