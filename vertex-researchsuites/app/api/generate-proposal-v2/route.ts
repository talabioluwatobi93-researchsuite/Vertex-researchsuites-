// New proposal route (template-based). The old route stays as fallback.
import { formatReference, VerifiedRef } from '@/lib/citationVerify';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb, requireUser } from '@/lib/serverDb';
import { checkJob, markJob } from '@/lib/jobGate';
import { callProposalChainTimed } from '@/lib/openrouter';

export const maxDuration = 60;

const NUMBERED = new Set(['Vancouver', 'IEEE', 'AMA']);

const plain = (s: string) =>
  s.replace(/\*\*|__|`/g, '').replace(/^#{1,6}\s*/gm, '').replace(/^\s*\*\s+/gm, '').trim();

function topicTitle(raw: string): string {
  const m = raw.match(/Topic\s*\d+\s*:\s*(.+)/i);
  return (m ? m[1] : raw.split('\n')[0]).replace(/[*#]/g, '').trim();
}

function buildReferenceItems(refs: VerifiedRef[], style: string): { text: string; url: string }[] {
  const list = NUMBERED.has(style)
    ? refs
    : [...refs].sort((a, b) => (a.authors[0]?.family || '').localeCompare(b.authors[0]?.family || ''));
  return list.map((r, i) => {
    const t = formatReference(r, style).replace(/\*/g, '');
    const text = style === 'IEEE' ? `[${i + 1}] ${t}` : NUMBERED.has(style) ? `${i + 1}. ${t}` : t;
    return { text, url: r.url };
  });
}

const SOON = 6000;

async function ask(prompt: string, deadline: number): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const left = deadline - Date.now();
    if (left < SOON) break;
    try {
      const r = await callProposalChainTimed(prompt, left);
      const text = plain(r.content || '');
      if (text) return text;
    } catch (err: any) {
      if (String(err && err.message).startsWith('CONFIG_ERROR')) throw err;
    }
  }
  return '';
}

async function handleProposal(req: NextRequest): Promise<NextResponse> {
  void req;
  return NextResponse.json({ error: 'Not implemented yet' }, { status: 501 });
}

export async function POST(req: NextRequest) {
  const db = adminDb();
  if (!db) return NextResponse.json({ proposal: 'Service is not configured.', error: 'Service is not configured.' }, { status: 500 });
  const user = await requireUser(req, db);
  if (!user) return NextResponse.json({ proposal: 'Please log in to continue.', error: 'Please log in to continue.' }, { status: 401 });
  const gate = await checkJob(req, db, user.id, 'research_topics');
  if (!gate.ok) return NextResponse.json({ proposal: gate.error, error: gate.error }, { status: gate.status });
  let act = '';
  let already = false;
  try { const b: any = await req.clone().json(); act = String((b && b.action) || ''); already = !!(b && b.delivered === true); } catch {}
  if (act === 'finish') {
    await markJob(db, user.id, gate.jobId, 'delivered');
    await markJob(db, user.id, gate.jobId, 'done');
    return NextResponse.json({ ok: true });
  }
  const res = await handleProposal(req);
  if (res.status >= 500) { if (!already) await markJob(db, user.id, gate.jobId, 'failed', 'http ' + res.status); }
  else if (res.ok) await markJob(db, user.id, gate.jobId, 'delivered');
  return res;
}
