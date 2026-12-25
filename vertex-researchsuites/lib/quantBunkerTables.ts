import { Paragraph, Table, ImageRun } from "docx";
import { makeTable, tableTitle, spacer, fmt, TableGroup, CitationStyle, makeTableStyled, tableTitleStyled } from "./quantBunkerDocx";

// ---- QuickChart.io chart image embed (server-side, no local canvas needed) ----
const COLOURS = ["#4E79A7","#F28E2B","#E15759","#76B7B2","#59A14F","#EDC948","#B07AA1","#FF9DA7","#9C755F","#BAB0AC"];
const colourList = (n: number) => Array.from({ length: n }, (_, i) => COLOURS[i % COLOURS.length]);
const wrap = (text: string, max: number): string[] => {
  const out: string[] = [];
  for (const word of String(text).trim().split(/\s+/)) {
    const last = out[out.length - 1];
    if (last !== undefined && (last + " " + word).length <= max) out[out.length - 1] = last + " " + word;
    else out.push(word);
  }
  return out;
};

async function buildChartImage(
  chartConfig: any,
  widthPx: number = 600,
  heightPx: number = 360
): Promise<Paragraph | null> {
  try {
    const chart = JSON.stringify(chartConfig)
      .split('"__TWO_DP__"').join("function(v){return Number(v).toFixed(2)}")
      .split('"__PIE__"').join("function(v,c){var t=c.dataset.data.reduce(function(a,b){return a+b},0);return v/t<0.04?'':v}");
    const res = await fetch("https://quickchart.io/chart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chart, width: widthPx, height: heightPx, backgroundColor: "white", version: "3", format: "png" }),
    });
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    return new Paragraph({
      alignment: "center",
      children: [
        new ImageRun({
          type: "png",
          data: buffer,
          transformation: { width: widthPx * 0.75, height: heightPx * 0.75 },
        }),
      ],
      spacing: { before: 120, after: 200 },
    });
  } catch (e) {
    console.error("Chart image fetch failed:", e);
    return null;
  }
}

// ---- Descriptives table ----
export function buildDescriptivesTable(
  descriptives: { name: string; role: string; n: number; mean: number; sd: number; min: number; max: number }[],
  tableNumber: number,
  citationStyle?: CitationStyle
): TableGroup[] {
  const caption = "Descriptive Statistics";
  const title = `Table ${tableNumber}. ${caption}`;
  const headers = ["Variable", "Role", "N", "Mean", "SD", "Min", "Max"];
  const rows = descriptives.map((d) => [
    d.name,
    d.role,
    String(d.n),
    fmt(d.mean),
    fmt(d.sd),
    fmt(d.min),
    fmt(d.max),
  ]);
  const titleBlocks: Paragraph[] = citationStyle ? tableTitleStyled(tableNumber, caption, citationStyle) : [tableTitle(title)];
  const tableBlock: Table = citationStyle ? makeTableStyled(headers, rows, citationStyle, true) : makeTable(headers, rows, true);
  return [
    {
      title,
      blocks: [...titleBlocks, tableBlock, spacer()],
    },
  ];
}

// ---- Frequency tables ----
export async function buildFrequencyTables(
  frequencyTables: {
    name: string;
    nValid: number;
    nMissing: number;
    rows: { label: string; frequency: number; percent: number; validPercent: number; cumulativePercent: number }[];
  }[],
  startTableNumber: number,
  citationStyle?: CitationStyle
): Promise<TableGroup[]> {
  const groups = await Promise.all(frequencyTables.map(async (ft, idx) => {
    const tableNumber = startTableNumber + idx;
    const caption = `Frequency Distribution for ${ft.name} (N valid = ${ft.nValid}, Missing = ${ft.nMissing})`;
    const title = `Table ${tableNumber}. ${caption}`;
    const headers = ["Value", "Frequency", "Percent", "Valid Percent", "Cumulative Percent"];
    const rows = ft.rows.map(r => [
      r.label,
      String(r.frequency),
      fmt(r.percent, 1),
      fmt(r.validPercent, 1),
      fmt(r.cumulativePercent, 1),
    ]);
    const titleBlocks: Paragraph[] = citationStyle ? tableTitleStyled(tableNumber, caption, citationStyle) : [tableTitle(title)];
    const tableBlock: Table = citationStyle ? makeTableStyled(headers, rows, citationStyle, true) : makeTable(headers, rows, true);

    const many = ft.rows.length > 6;
    const labels = ft.rows.map(r => `${String(r.label).trim()}: ${r.frequency} (${fmt(r.percent, 1)}%)`);
    const data = ft.rows.map(r => r.frequency);
    const chartConfig: any = many
      ? {
          type: "bar",
          data: { labels: ft.rows.map(r => wrap(r.label, 35)), datasets: [{ data, backgroundColor: colourList(data.length) }] },
          options: {
            indexAxis: "y",
            plugins: { title: { display: true, text: ft.name }, legend: { display: false }, datalabels: { display: true, anchor: "end", align: "end", color: "#222222" } },
            scales: { x: { beginAtZero: true, grace: "10%" } },
          },
        }
      : {
          type: "pie",
          data: { labels, datasets: [{ data, backgroundColor: colourList(data.length) }] },
          options: {
            plugins: { title: { display: true, text: ft.name }, legend: { position: "bottom" }, datalabels: { display: true, color: "#ffffff", font: { weight: "bold" }, formatter: "__PIE__" } },
          },
        };
    const chartImage = await buildChartImage(chartConfig, 600, many ? Math.min(850, 90 + data.length * 38) : 360);

    const blocks: (Paragraph | Table)[] = [...titleBlocks, tableBlock];
    if (chartImage) blocks.push(chartImage);
    blocks.push(spacer());

    return { title, blocks };
  }));
  return groups;
}

// ---- Item descriptives (Likert-style construct tables) ----
export async function buildItemDescriptivesTables(
  itemDescriptives: {
    constructName: string;
    scaleMin: number;
    scaleMax: number;
    items: {
      label: string;
      n: number;
      pointPercents: Record<number, number>;
      mean: number | null;
      sd: number | null;
      overallPercent: number | null;
    }[];
    totalMean: number | null;
    totalSD: number | null;
    totalOverallPercent: number | null;
  }[],
  startTableNumber: number,
  citationStyle?: CitationStyle
): Promise<TableGroup[]> {
  const groups = await Promise.all(itemDescriptives.map(async (construct, idx) => {
    const tableNumber = startTableNumber + idx;
    const scalePoints: number[] = [];
    for (let p = construct.scaleMin; p <= construct.scaleMax; p++) scalePoints.push(p);

    const caption = `Item Descriptives for ${construct.constructName}`;
    const title = `Table ${tableNumber}. ${caption}`;
    const headers = ["Item", "N", ...scalePoints.map(p => `Point ${p} (%)`), "Mean", "SD", "Overall %"];

    const rows = construct.items.map((item) => [
      item.label,
      String(item.n),
      ...scalePoints.map(p => fmt(item.pointPercents[p], 1)),
      fmt(item.mean),
      fmt(item.sd),
      fmt(item.overallPercent, 1),
    ]);

    rows.push([
      "Total (Composite)",
      "",
      ...scalePoints.map(() => ""),
      fmt(construct.totalMean),
      fmt(construct.totalSD),
      fmt(construct.totalOverallPercent, 1),
    ]);

    const titleBlocks: Paragraph[] = citationStyle ? tableTitleStyled(tableNumber, caption, citationStyle) : [tableTitle(title)];
    const tableBlock: Table = citationStyle ? makeTableStyled(headers, rows, citationStyle, true) : makeTable(headers, rows, true);

    const wide = construct.items.length > 6;
    const meanAxis = { min: 0, max: construct.scaleMax };
    const chartConfig: any = {
      type: "bar",
      data: {
        labels: construct.items.map(item => wrap(item.label, wide ? 40 : 18)),
        datasets: [{ label: "Mean", data: construct.items.map(item => Number((item.mean ?? 0).toFixed(2))), backgroundColor: COLOURS[0] }],
      },
      options: {
        indexAxis: wide ? "y" : "x",
        layout: { padding: { top: 10, right: 40 } },
        plugins: {
          title: { display: true, text: construct.constructName, padding: { bottom: 24 } },
          legend: { display: false },
          datalabels: { display: true, anchor: "end", align: "end", color: "#222222", font: { weight: "bold" }, formatter: "__TWO_DP__" },
        },
        scales: wide ? { x: meanAxis } : { y: meanAxis },
      },
    };
    const chartImage = await buildChartImage(chartConfig, 800, wide ? Math.min(850, 90 + construct.items.length * 55) : 500);

    const blocks: (Paragraph | Table)[] = [new Paragraph({ pageBreakBefore: true }), ...titleBlocks, tableBlock];
    if (chartImage) blocks.push(chartImage);
    blocks.push(spacer());

    return { title, blocks };
  }));
  return groups;
}

// ---- Pilot study reliability table (scores typed by the researcher) ----
export function buildPilotReliabilityTable(
  reliabilityInfo: any,
  tableNumber: number,
  citationStyle?: CitationStyle
): TableGroup[] {
  const list: any[] = Array.isArray(reliabilityInfo?.constructs) ? reliabilityInfo.constructs : [];
  const items = list.filter((c: any) => c && c.role !== "Demographic");
  if (items.length === 0) return [];
  const caption = "Pilot Study Reliability for Study Constructs";
  const title = `Table ${tableNumber}. ${caption}`;
  const headers = ["Construct", "Cronbach\u2019s Alpha (Pilot Study)"];
  const rows = items.map((c: any) => {
    const a = c.cronbach_alpha;
    const ok = a !== null && a !== undefined && a !== "" && Number.isFinite(Number(a));
    return [String(c.name ?? ""), ok ? Number(a).toFixed(3) : "Not reported"];
  });
  const titleBlocks: Paragraph[] = citationStyle ? tableTitleStyled(tableNumber, caption, citationStyle) : [tableTitle(title)];
  const tableBlock: Table = citationStyle ? makeTableStyled(headers, rows, citationStyle, true) : makeTable(headers, rows, true);
  const note = new Paragraph({
    text: "Note. Scores were obtained from a pilot study and reported by the researcher. They were not calculated from the main dataset.",
    spacing: { after: 200 },
  });
  return [{ title, blocks: [...titleBlocks, tableBlock, note, spacer()] }];
}
