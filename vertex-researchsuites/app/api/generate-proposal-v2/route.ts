// New proposal route (template-based). The old route stays as fallback.
import { formatReference, VerifiedRef } from '@/lib/citationVerify';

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
