import { createHash } from "crypto";
import { Footer, PageBreak, PageNumber, Paragraph, TextRun } from "docx";

const METHODS: Record<string, string> = {
  descriptives: "Descriptive statistics", frequencyTables: "Frequency distribution",
  itemDescriptives: "Item descriptives", ttest: "Independent samples t-test",
  paired: "Paired samples t-test", mannwhitney: "Mann-Whitney U test",
  wilcoxon: "Wilcoxon signed-rank test", anova: "One-way ANOVA", twowayanova: "Two-way ANOVA",
  chisquare: "Chi-square test", kruskalwallis: "Kruskal-Wallis test", correlation: "Correlation",
  regression: "Regression", moderation: "Moderation", mediation: "Mediation", logistic: "Logistic regression",
};

export function buildReportIdentity(session: any, sessionId: string) {
  const r: any = session?.results || {};
  const sha = (t: string) => createHash("sha256").update(t).digest("hex");
  const created = new Date(session?.created_at || Date.now());
  const zone = "Africa/Lagos";
  const day = created.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: zone });
  const stamp = created.toLocaleDateString("en-CA", { timeZone: zone }).split("-").join("");
  const id = `VRS-${stamp}-${sha(String(sessionId)).slice(0, 6).toUpperCase()}`;
  const freq: any[] = Array.isArray(r.frequencyTables) ? r.frequencyTables : [];
  const desc: any[] = Array.isArray(r.descriptives) ? r.descriptives : [];
  const items: any[] = Array.isArray(r.itemDescriptives) ? r.itemDescriptives : [];
  const n = Math.max(0, ...desc.map((d) => Number(d.n) || 0), ...freq.map((f) => (Number(f.nValid) || 0) + (Number(f.nMissing) || 0)));
  const variables = [...freq, ...desc].map((v) => String(v.name ?? "").trim()).filter(Boolean);
  const scales = Array.from(new Set(items.map((i) => `${i.scaleMin} to ${i.scaleMax}`)));
  const methods = Object.keys(METHODS).filter((k) => r[k] || r[k + "_runs"]).map((k) => METHODS[k]);

  const line = (label: string, value: string) =>
    new Paragraph({ spacing: { after: 140 }, children: [new TextRun({ text: `${label}: `, bold: true }), new TextRun(value)] });
  const heading = (text: string) =>
    new Paragraph({ spacing: { after: 300 }, children: [new TextRun({ text, bold: true, size: 32 })] });

  const cover: Paragraph[] = [
    heading("Quantitative Analysis Report"),
    line("Report ID", id),
    line("Analysis created", day),
    ...(n ? [line("Sample size", `N = ${n}`)] : []),
    line("Analysis type", "Quantitative"),
    line("Software", "Vertex ResearchSuite v1.0"),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const closing: Paragraph[] = [
    new Paragraph({ children: [new PageBreak()] }),
    heading("Report Details"),
    line("Report ID", id),
    line("Results fingerprint (SHA-256)", sha(JSON.stringify(r))),
    ...(variables.length ? [line("Variables summarised", Array.from(new Set(variables)).join(", "))] : []),
    ...(scales.length ? [line("Item scale", scales.join("; "))] : []),
    ...(methods.length ? [line("Methods", methods.join(", "))] : []),
  ];

  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: "center",
        children: [new TextRun({ size: 16, color: "666666", children: [`Vertex ResearchSuite | Report ID: ${id}${n ? ` | N=${n}` : ""} | ${day} | Page `, PageNumber.CURRENT] })],
      }),
    ],
  });

  return { cover, closing, footer };
}
