// Joins the cover, AI-written parts and fixed template text into one plain-text proposal.
// Line markers: §V cover, §C chapter, §H heading, §S sub-heading, §I item, §L label, §F formula, §R reference.
import { CHAPTERS, DESIGN_TEXT, hasHypotheses, yamane, validityText, collectionText, ethicsText, analysisText } from './proposalTemplateText';
import type { StudyType } from './proposalTemplateText';

export interface AssembleInput {
  cover: Record<string, string>; type: StudyType; department: string;
  N: number; population: string; style: string; tests: string[];
  fill: Record<string, string>; refs: string[]; feedback: string;
}

const FALLBACK = "This section could not be generated. Please write it with your supervisor's guidance.";
const clean = (s: string) => s.replace(/\*\*|__|^#{1,6}\s*/gm, '').trim();

function aiLines(num: string, raw: string | undefined): string[] {
  const t = clean(raw || '');
  if (!t) return [FALLBACK];
  const out: string[] = [];
  for (const l of t.split('\n').map((x) => x.trim()).filter(Boolean)) {
    if (/^\d\.\d\.\d\s/.test(l)) out.push('§S ' + l);
    else if ((num === '1.3' || num === '1.4' || num === '1.5') && /^(\d+[.)]|H0\d)/.test(l)) out.push('§I ' + l);
    else if (num === '1.8' && /^[^:]{2,60}:\s/.test(l)) out.push('§L ' + l.replace(/:\s/, '|'));
    else out.push(l);
  }
  return out;
}

function fixedLines(num: string, a: AssembleInput, style: string): string[] {
  const y = yamane(a.N);
  const quant = a.type !== 'qualitative';
  const qual = a.type !== 'quantitative';
  if (num === '3.1') return [DESIGN_TEXT[a.type]];
  if (num === '3.2') return [`The target population for this study comprises ${a.population}. The population is estimated at «${a.N}» individuals.`];
  if (num === '3.3') {
    const out: string[] = [];
    if (quant) out.push(`To determine a statistically representative sample size from the population of «${a.N}», the Taro Yamane (1967) formula will be applied at a 0.05 margin of error:`, '§F n = N / [1 + N(e)²]', `Where: n = required sample size; N = total population («${a.N}»); and e = level of precision (0.05). Substituting the values yields a minimum sample size of «${y.n}» respondents, increased by 10% to account for non-response, giving «${y.distributed}» copies of the questionnaire to be distributed. Note: the population figure is an estimate; replace it with the official figure and recompute n using the formula above.`, 'A stratified random sampling technique will be employed. The population will be stratified by academic level, proportionate allocation will be used to determine the number of respondents per stratum, and simple random sampling will be used to administer the instrument.');
    if (qual) out.push('Participants for the interviews will be selected using purposive sampling, based on their relevant knowledge and experience of the phenomenon. About 10 to 15 participants will be interviewed, and recruitment will stop when no new themes emerge (data saturation).');
    return out;
  }
  if (num === '3.5') return validityText(a.type, a.department).map((x) => `§L ${x.label}|${x.text}`);
  if (num === '3.6') return [collectionText(a.type)];
  if (num === '3.7') return [analysisText(a.type, a.tests)];
  return [ethicsText(style)];
}

const AI_KEYS = new Set(['1.1', '1.2', '1.3', '1.4', '1.5', '1.6', '1.7', '1.8', '2.1', '2.2', '2.3', '2.4', '3.4']);

export function assembleProposal(a: AssembleInput): string {
  const style = ({ APA7: 'APA (7th Edition)', APA6: 'APA (6th Edition)', MLA9: 'MLA (9th Edition)', Chicago17: 'Chicago (17th Edition)', Harvard: 'Harvard', Vancouver: 'Vancouver', IEEE: 'IEEE', Turabian9: 'Turabian (9th Edition)', OSCOLA: 'OSCOLA', AMA: 'AMA' } as Record<string, string>)[a.style] || a.style;
  const out: string[] = [];
  for (const [k, v] of Object.entries(a.cover)) out.push(`§V ${k}|${v}`);
  for (const ch of CHAPTERS) {
    out.push(`§C ${ch.name}|${ch.title}`);
    for (const h of ch.headings) {
      if (h.num === '1.5' && !hasHypotheses(a.type)) continue;
      out.push(`§H ${h.num} ${h.title}`);
      out.push(...(AI_KEYS.has(h.num) ? aiLines(h.num, a.fill[h.num]) : fixedLines(h.num, a, style)));
    }
  }
  out.push(`§C CHAPTER REFERENCES|(${style.replace(/[()]/g, "").toUpperCase()} FORMAT)`);
  out.push(...(a.refs.length ? a.refs.map((r) => `§R ${r}`) : ['No verified references could be retrieved for this topic. Please add your own sources.']));
  if (a.feedback.trim()) {
    out.push('§C BONUS|SUPERVISOR-STYLE FEEDBACK');
    for (const l of clean(a.feedback).split('\n').map((x) => x.trim()).filter(Boolean)) out.push(/^(Section|Question|Answer):\s/.test(l) ? '§L ' + l.replace(/:\s/, '|') : l);
  }
  return out.join('\n');
}
