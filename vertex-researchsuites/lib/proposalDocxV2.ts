// Word export for the proposal template (A4, Times New Roman 12pt, double spaced).
// Takes structured data, not one text string. The old proposalDocx.ts is untouched.
import {
  AlignmentType, Document, Footer, Packer, PageNumber, Paragraph, TextRun,
} from 'docx';

export interface Cover {
  title: string; name: string; matric: string; department: string; faculty: string;
  university: string; degree: string; course: string; supervisor: string; monthYear: string;
}

export type DocBlock =
  | { kind: 'chapter'; name: string; title: string }
  | { kind: 'heading'; text: string }
  | { kind: 'sub'; text: string }
  | { kind: 'para'; text: string }
  | { kind: 'item'; text: string }
  | { kind: 'label'; label: string; text: string }
  | { kind: 'formula'; text: string }
  | { kind: 'ref'; text: string };

const FONT = 'Times New Roman';
const DOUBLE = 480;

function run(text: string, bold = false, italics = false, size = 24): TextRun {
  return new TextRun({ text, bold, italics, size, font: FONT });
}

function runs(text: string, bold = false, italics = false, size = 24): TextRun[] {
  return text.split(/(«[^»]*»)/).filter(Boolean).map((p) =>
    p.startsWith('«') && p.endsWith('»')
      ? new TextRun({ text: p.slice(1, -1), bold, italics, size, font: FONT, highlight: 'yellow' })
      : new TextRun({ text: p, bold, italics, size, font: FONT }));
}

function coverParas(c: Cover): Paragraph[] {
  const U = (s: string) => s.trim().toUpperCase();
  const mk = (lines: string[], before: number) => new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { line: DOUBLE, before },
    children: lines.map((l, i) => new TextRun({ text: l, bold: true, size: 24, font: FONT, break: i ? 1 : 0 })),
  });
  const dept = `A RESEARCH PROPOSAL SUBMITTED TO THE DEPARTMENT OF ${U(c.department)}, FACULTY OF ${U(c.faculty)}, ${U(c.university)}`;
  const degree = `IN PARTIAL FULFILMENT OF THE REQUIREMENTS FOR THE AWARD OF ${c.degree.trim()} DEGREE IN ${U(c.course)}`;
  return [
    mk([U(c.title)], 480),
    mk(['BY', U(c.name), `MATRICULATION NUMBER: ${U(c.matric)}`], 720),
    mk([dept], 960),
    mk([degree], 720),
    mk([`SUPERVISOR: ${U(c.supervisor)}`], 720),
    mk([U(c.monthYear)], 720),
  ];
}

function blockPara(b: DocBlock): Paragraph {
  const j = AlignmentType.JUSTIFIED;
  const L = AlignmentType.LEFT;
  switch (b.kind) {
    case 'chapter': return new Paragraph({ alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { line: DOUBLE, before: 240, after: 240 }, children: [run(b.name, true, false, 28), new TextRun({ text: b.title, bold: true, size: 28, font: FONT, break: 1 })] });
    case 'heading': return new Paragraph({ alignment: L, spacing: { line: DOUBLE, before: 240, after: 120 }, children: runs(b.text, true) });
    case 'sub': return new Paragraph({ alignment: L, spacing: { line: DOUBLE, before: 120, after: 80 }, children: runs(b.text, true, true) });
    case 'item': return new Paragraph({ alignment: L, spacing: { line: DOUBLE }, indent: { left: 720 }, children: runs(b.text) });
    case 'label': return new Paragraph({ alignment: j, spacing: { line: DOUBLE }, indent: { firstLine: 720 }, children: [run(b.label + ': ', true), ...runs(b.text)] });
    case 'formula': return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: DOUBLE }, children: runs(b.text, true) });
    case 'ref': return new Paragraph({ alignment: L, spacing: { line: DOUBLE }, indent: { left: 720, hanging: 720 }, children: runs(b.text) });
    default: return new Paragraph({ alignment: j, spacing: { line: DOUBLE }, indent: { firstLine: 720 }, children: runs(b.text) });
  }
}

export async function proposalToDocxBlobV2(cover: Cover, blocks: DocBlock[]): Promise<Blob> {
  const footer = new Footer({
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 24, font: FONT })] })],
  });
  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, right: 1440, bottom: 1440, left: 1800, header: 720, footer: 720 } } },
      footers: { default: footer },
      children: [...coverParas(cover), ...blocks.map(blockPara)],
    }],
  });
  return Packer.toBlob(doc);
}
