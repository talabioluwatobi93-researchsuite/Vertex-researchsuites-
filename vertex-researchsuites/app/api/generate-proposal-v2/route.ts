// New proposal route (template-based). The old route stays as fallback.
import { formatReference, VerifiedRef } from '@/lib/citationVerify';
import { NextRequest, NextResponse } from 'next/server';
import { adminDb, requireUser } from '@/lib/serverDb';
import { checkJob, markJob } from '@/lib/jobGate';
import { callProposalChainTimed } from '@/lib/openrouter';
import type { StudyType } from '@/lib/proposalTemplateText';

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

const WORDS: Record<string, number> = { '1.345': 200, '1.6': 100, '1.7': 100, '1.8': 100, '2.3': 150, '3.4': 150 };

function sectionPrompt(ctx: string, topic: string, key: string, task: string): string {
  return `You are an experienced academic research supervisor in Nigeria, writing one part of a student's research proposal.\n\n${ctx}\n\nChosen topic:\n${topic}\n\nTask: ${task}\n\nSTRICT RULES:\n- About ${WORDS[key]} words in total. Be precise, not verbose.\n- Clear, professional academic English for a Nigerian university.\n- Do NOT write any heading or title, preamble or closing remarks.\n- Do NOT cite any article, book or publication year.\n- No markdown symbols and no bullet points.`;
}

const TASKS: Record<string, string> = {
  '1.6': 'Write the significance of the study: who benefits from it (students, institutions, policy makers, future researchers) and how.',
  '1.7': 'Write the scope of the study: the topic area, the study population, the location and the period covered.',
  '1.8': 'Define the key variables or concepts of the topic operationally, one per line, in the form "Term: how it is measured or understood in this study". Give 4 to 6 terms.',
  '2.3': 'Name exactly TWO theories that support this topic. For each, give its name, who proposed it, its core ideas, and how it applies to this study.',
  '3.4': 'Describe the research instrument that fits the study type above (questionnaire for quantitative, interview guide for qualitative, both for mixed): its sections, the type of items and the response scale, in a short paragraph.',
};

function objectivesPrompt(ctx: string, topic: string, hyp: boolean): string {
  const task = 'Write the parts below, each starting with its tag on its own line. [1.3] one sentence starting "The aim of this study is to", then 3 to 4 specific objectives, one per line, numbered 1. 2. 3., each starting with "To". [1.4] one research question per objective, in the same order, numbered 1. 2. 3., each ending with a question mark.' + (hyp ? ' [1.5] one null hypothesis per research question, in the same order, in the form "H01: There is no significant relationship between X and Y", numbered H01, H02, H03.' : '');
  return sectionPrompt(ctx, topic, '1.345', task);
}

function populationPrompt(topic: string, dept: string): string {
  return `Topic: ${topic}\nDepartment: ${dept}\nSuggest the most suitable study population group (for example "undergraduate students of the department") and a realistic estimated number N of individuals in it at a Nigerian university. Reply with ONLY JSON like {"group":"...","N":2500} and nothing else.`;
}

function ctxText(institution: string, course: string, department: string, type: StudyType): string {
  return `Student details:\nInstitution: ${institution}\nCourse of study: ${course}\nDepartment: ${department}\nStudy type: ${type}`;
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
