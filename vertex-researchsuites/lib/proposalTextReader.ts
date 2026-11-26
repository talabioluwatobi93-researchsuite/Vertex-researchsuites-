// Reads the assembled "§" marker text back into Cover + DocBlock[].
import type { Cover, DocBlock } from './proposalDocxV2';

export function isTemplateProposal(text: string): boolean {
  return text.trimStart().startsWith('§V');
}

export function parseProposalText(text: string): { cover: Cover; blocks: DocBlock[] } {
  const cover: Cover = {
    title: '', name: '', matric: '', department: '', faculty: '',
    university: '', degree: '', course: '', supervisor: '', monthYear: '',
  };
  const blocks: DocBlock[] = [];
  const kinds: Record<string, string> = { H: 'heading', S: 'sub', I: 'item', F: 'formula', R: 'ref' };
  const split = (s: string): [string, string] => {
    const i = s.indexOf('|');
    return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^§([VCHSIFRL])\s?(.*)$/.exec(line);
    if (!m) { blocks.push({ kind: 'para', text: line }); continue; }
    const rest = m[2];
    if (m[1] === 'V') {
      const [k, v] = split(rest);
      if (k in cover) (cover as unknown as Record<string, string>)[k] = v;
    } else if (m[1] === 'C') {
      const [name, title] = split(rest);
      blocks.push({ kind: 'chapter', name, title });
    } else if (m[1] === 'L') {
      const [label, body] = split(rest);
      blocks.push({ kind: 'label', label, text: body });
    } else {
      blocks.push({ kind: kinds[m[1]], text: rest } as DocBlock);
    }
  }
  return { cover, blocks };
}
