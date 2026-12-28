import { Paragraph as VxNote, TextRun as VxText } from 'docx'
import { Paragraph, Table } from "docx";
import { makeTable as baseMakeTable, tableTitle, spacer, fmt as fmtBase, fmtP, TableGroup, CitationStyle, makeTableStyled } from "./quantBunkerDocx";

// Analysis tables: whole numbers stay whole; other statistics show 3 decimals.
function fmt(n: number | null | undefined, decimals?: number): string {
  if (n === null || n === undefined || Number.isNaN(n)) return fmtBase(n, 3)
  if (decimals === 0) return fmtBase(n, 0)
  return Number.isInteger(n) ? String(n) : fmtBase(n, 3)
}


// ---- Correlation matrix (Pearson, + Spearman if present) ----
export function buildCorrelationTables(corr: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const headers = ["", ...corr.labels];
  const buildRows = (matrix: any[]) =>
    matrix.map((row: any, i: number) => [
      row.name,
      ...row.cells.map((c: any, j: number) => {
        if (i === j) return "—";
        const stars = c.p !== null && c.p < 0.001 ? "***" : c.p !== null && c.p < 0.01 ? "**" : c.p !== null && c.p < 0.05 ? "*" : "";
        return `${fmt(c.r, 3)}${stars}`;
      }),
    ]);

  const pearsonTitle = `Table ${tableNumber}. Pearson Correlation Matrix`;
  const groups: TableGroup[] = [
    { title: pearsonTitle, blocks: [tableTitle(pearsonTitle), makeTable(headers, buildRows(corr.matrix), true), new VxNote({ children: [new VxText({ text: 'Note. * p < .05. ** p < .01. *** p < .001.', italics: true, size: 20 })] }), spacer()] },
  ];

  if (corr.spearmanMatrix) {
    const spearmanTitle = `Table ${tableNumber + 1}. Spearman's Rank Correlation Matrix`;
    groups.push({
      title: spearmanTitle,
      blocks: [tableTitle(spearmanTitle), makeTable(headers, buildRows(corr.spearmanMatrix), true), new VxNote({ children: [new VxText({ text: 'Note. * p < .05. ** p < .01. *** p < .001.', italics: true, size: 20 })] }), spacer()],
    });
  }

  // ---- Other correlation types (added only when that analysis was run) ----
  const addStars = (p: any) => (p === null || p === undefined ? '' : p < 0.001 ? '***' : p < 0.01 ? '**' : p < 0.05 ? '*' : '')
  const cellR = (c: any) => (c && c.r !== null && c.r !== undefined ? `${fmt(c.r, 3)}${addStars(c.p)}` : '')
  const cellP = (c: any) => (c && c.p !== null && c.p !== undefined ? fmt(c.p, 3) : '')
  const cellN = (v: any) => (v === null || v === undefined ? '' : String(v))
  let nextNo = tableNumber + (corr.spearmanMatrix ? 2 : 1)
  if (corr.partial && Array.isArray(corr.partial.matrix) && Array.isArray(corr.partial.labels)) {
    const pTitle = `Table ${nextNo}. Partial Correlations (controlling for ${(corr.partial.controls || []).join(', ')})`
    nextNo++
    const pRows: string[][] = []
    corr.partial.matrix.forEach((row: any) => {
      const cells: any[] = row.cells || []
      pRows.push([row.name, 'Partial r', ...cells.map(cellR)])
      pRows.push(['', 'Sig. (2-tailed)', ...cells.map(cellP)])
      pRows.push(['', 'df', ...cells.map((c: any) => cellN(c && c.df))])
      pRows.push(['', 'N', ...cells.map((c: any) => cellN(c && c.n))])
    })
    groups.push({ title: pTitle, blocks: [tableTitle(pTitle), makeTable(['Variable', 'Statistic', ...corr.partial.labels], pRows, true), spacer()] })
  }
  for (const bin of ((corr.binaries || (corr.binary ? [corr.binary] : [])) as any[])) { if (!bin || !Array.isArray(bin.rows)) continue
    const bTitle = `Table ${nextNo}. Point-Biserial / Phi Correlations with ${bin.name} (${bin.label0} = 0, ${bin.label1} = 1)`
    nextNo++
    const bRows: string[][] = bin.rows.map((r: any) => [r.name, cellR(r), cellP(r), cellN(r.df), cellN(r.n)])
    groups.push({ title: bTitle, blocks: [tableTitle(bTitle), makeTable(['Variable', 'r', 'Sig. (2-tailed)', 'df', 'N'], bRows, true), spacer()] })
  }
  for (const it of ((corr.itemsList || (corr.items ? [corr.items] : [])) as any[])) { if (!it || !Array.isArray(it.matrix) || !Array.isArray(it.labels)) continue
    const iTitle = `Table ${nextNo}. Inter-Item Correlations for ${it.construct}`
    nextNo++
    const iRows: string[][] = []
    it.matrix.forEach((row: any[], i: number) => {
      iRows.push([it.labels[i], 'Pearson r', ...row.map(cellR)])
      iRows.push(['', 'Sig. (2-tailed)', ...row.map(cellP)])
    })
    groups.push({ title: iTitle, blocks: [tableTitle(iTitle), makeTable(['Item', 'Statistic', ...it.labels], iRows, true), spacer()] })
    const tTitle = `Table ${nextNo}. Corrected Item-Total Correlations for ${it.construct}`
    nextNo++
    const tRows: string[][] = (it.itemTotal || []).map((c: any, i: number) => [it.labels[i], cellR(c), cellP(c), cellN(it.n)])
    groups.push({ title: tTitle, blocks: [tableTitle(tTitle), makeTable(['Item', 'Corrected item-total r', 'Sig. (2-tailed)', 'N'], tRows, true), spacer()] })
  }

  return groups;
}

// ---- Linear regression ----
export function buildRegressionTables(reg: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const modelTitle = `Table ${tableNumber}. Model Summary for ${reg.dvName}`;
  const anovaTitle = `Table ${tableNumber + 1}. ANOVA for ${reg.dvName}`;
  const coefTitle = `Table ${tableNumber + 2}. Regression Coefficients for ${reg.dvName}`;

  return [
    {
      title: modelTitle,
      blocks: [
        tableTitle(modelTitle),
        makeTable(
          ["R", "R²", "Adjusted R²", "Std. Error"],
          [[fmt(reg.modelSummary.r), fmt(reg.modelSummary.rSquared), fmt(reg.modelSummary.adjRSquared), fmt(reg.modelSummary.stdError)]],
          false
        ),
        spacer(),
      ],
    },
    {
      title: anovaTitle,
      blocks: [
        tableTitle(anovaTitle),
        makeTable(
          ["Source", "SS", "df", "MS", "F", "p"],
          [
            ["Regression", fmt(reg.anova.regression?.ss ?? reg.anova.regression), fmt(reg.anova.regression?.df ?? reg.anova.df1, 0), fmt(reg.anova.regression?.ms), fmt(reg.anova.F), fmtP(reg.anova.p)],
            ["Residual", fmt(reg.anova.residual?.ss ?? reg.anova.residual), fmt(reg.anova.residual?.df ?? reg.anova.df2, 0), fmt(reg.anova.residual?.ms), "", ""],
            ["Total", fmt(reg.anova.total?.ss ?? reg.anova.total), fmt(reg.anova.total?.df ?? ((reg.anova.df1 != null && reg.anova.df2 != null) ? reg.anova.df1 + reg.anova.df2 : null), 0), "", "", ""],
          ],
          true
        ),
        spacer(),
      ],
    },
    {
      title: coefTitle,
      blocks: [
        tableTitle(coefTitle),
        makeTable(
          reg.coefficients.some((c: any) => c.vif != null) ? ["Predictor", "B", "SE", "Beta", "t", "p", "Tolerance", "VIF"] : ["Predictor", "B", "SE", "Beta", "t", "p"],
          reg.coefficients.map((c: any) => reg.coefficients.some((x: any) => x.vif != null) ? [c.name, fmt(c.B), fmt(c.SE), fmt(c.beta), fmt(c.t), fmtP(c.p), c.tolerance != null ? fmt(c.tolerance, 3) : "", c.vif != null ? fmt(c.vif, 3) : ""] : [c.name, fmt(c.B), fmt(c.SE), fmt(c.beta), fmt(c.t), fmtP(c.p)]),
          true
        ),
        spacer(),
      ],
    },
  ];
}

// ---- Moderation analysis ----
export function buildModerationTables(mod: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const modelTitle = `Table ${tableNumber}. Model Summary for ${mod.outcomeName}`;
  const anovaTitle = `Table ${tableNumber + 1}. Moderation ANOVA for ${mod.outcomeName}`;
  const coefTitle = `Table ${tableNumber + (mod.anova ? 2 : 1)}. Moderation Coefficients (${mod.predictorName} x ${mod.moderatorName} on ${mod.outcomeName})`;

  return [
    {
      title: modelTitle,
      blocks: [
        tableTitle(modelTitle),
        makeTable(
          ["R", "R²", "Adjusted R²", "Std. Error"],
          [[fmt(mod.modelSummary.r), fmt(mod.modelSummary.rSquared), fmt(mod.modelSummary.adjRSquared), fmt(mod.modelSummary.stdError)]],
          false
        ),
        spacer(),
      ],
    },
    ...(mod.anova
      ? [
          {
            title: anovaTitle,
            blocks: [
              tableTitle(anovaTitle),
              makeTable(
                ["Source", "SS", "df", "MS", "F", "p"],
                [
                  ["Regression", fmt(mod.anova.regression?.ss), fmt(mod.anova.regression?.df, 0), fmt(mod.anova.regression?.ms), fmt(mod.anova.F), fmtP(mod.anova.p)],
                  ["Residual", fmt(mod.anova.residual?.ss), fmt(mod.anova.residual?.df, 0), fmt(mod.anova.residual?.ms), "", ""],
                  ["Total", fmt(mod.anova.total?.ss), fmt(mod.anova.total?.df, 0), "", "", ""],
                ],
                true
              ),
              spacer(),
            ],
          },
        ]
      : []),
    {
      title: coefTitle,
      blocks: [
        tableTitle(coefTitle),
        makeTable(
          ["Term", "B", "SE", "Beta", "t", "p", ...(mod.coefficients.some((x: any) => x.vif != null) ? ["Tolerance", "VIF"] : [])],
          mod.coefficients.map((c: any) => [c.name, fmt(c.B), fmt(c.SE), fmt(c.beta), fmt(c.t), fmtP(c.p), ...(mod.coefficients.some((x: any) => x.vif != null) ? [c.tolerance != null ? fmt(c.tolerance, 3) : "—", c.vif != null ? fmt(c.vif, 3) : "—"] : [])]),
          true
        ),
        spacer(),
      ],
    },
  // PHASE7D: interaction step and simple slopes tables
  ...(mod.deltaR2
    ? [
        {
          title: `Table ${tableNumber + (mod.anova ? 3 : 2)}. Interaction Step for ${mod.outcomeName}`,
          blocks: [
            tableTitle(`Table ${tableNumber + (mod.anova ? 3 : 2)}. Interaction Step for ${mod.outcomeName}`),
            makeTable(
              ["R² change", "F change", "df1", "df2", "p"],
              [[fmt(mod.deltaR2.value, 4), fmt(mod.deltaR2.F), fmt(mod.deltaR2.df1, 0), fmt(mod.deltaR2.df2, 0), fmtP(mod.deltaR2.p)]],
              false
            ),
            spacer(),
          ],
        },
      ]
    : []),
  ...(Array.isArray(mod.simpleSlopes) && mod.simpleSlopes.length > 0
    ? [
        {
          title: `Table ${tableNumber + (mod.anova ? 3 : 2) + (mod.deltaR2 ? 1 : 0)}. Simple Slopes of ${mod.predictorName} on ${mod.outcomeName}`,
          blocks: [
            tableTitle(`Table ${tableNumber + (mod.anova ? 3 : 2) + (mod.deltaR2 ? 1 : 0)}. Simple Slopes of ${mod.predictorName} on ${mod.outcomeName}`),
            makeTable(
              ["Moderator level", "Moderator value", "B", "SE", "t", "p", "95% CI"],
              mod.simpleSlopes.map((sl: any) => [sl.label, sl.wValue !== null && sl.wValue !== undefined ? fmt(sl.wValue) : "-", fmt(sl.B), fmt(sl.SE), fmt(sl.t), fmtP(sl.p), `[${fmt(sl.ciLower)}, ${fmt(sl.ciUpper)}]`]),
              true
            ),
            spacer(),
          ],
        },
      ]
    : []),
  ];
}

// ---- Two-way ANOVA ----
export function buildTwoWayAnovaTables(twa: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const anovaTitle = `Table ${tableNumber}. Two-Way ANOVA for ${twa.outcomeVariableName}`;
  const cellTitle = `Table ${tableNumber + 1}. Cell Statistics (${twa.factorAName} x ${twa.factorBName})`;
  const marginalATitle = `Table ${tableNumber + 2}. Marginal Means for ${twa.factorAName}`;
  const marginalBTitle = `Table ${tableNumber + 3}. Marginal Means for ${twa.factorBName}`;

  return [
    {
      title: anovaTitle,
      blocks: [
        tableTitle(anovaTitle),
        makeTable(
          ["Source", "SS", "df", "MS", "F", "p"],
          twa.anovaTable.map((row: any) => [
            row.source,
            fmt(row.ss),
            fmt(row.df, 0),
            row.ms !== null && row.ms !== undefined ? fmt(row.ms) : "",
            row.F !== null && row.F !== undefined ? fmt(row.F) : "",
            row.p !== null && row.p !== undefined ? fmtP(row.p) : "",
          ]),
          true
        ),
        spacer(),
      ],
    },
    {
      title: cellTitle,
      blocks: [
        tableTitle(cellTitle),
        makeTable(
          [twa.factorAName, twa.factorBName, "N", "Mean", "SD"],
          twa.cellStats.map((c: any) => [c.factorALevel, c.factorBLevel, String(c.n), fmt(c.mean), fmt(c.sd)]),
          true
        ),
        spacer(),
      ],
    },
    {
      title: marginalATitle,
      blocks: [
        tableTitle(marginalATitle),
        makeTable(
          [twa.factorAName, "N", "Mean", "SD"],
          twa.marginalA.map((m: any) => [m.level, String(m.n), fmt(m.mean), fmt(m.sd)]),
          true
        ),
        spacer(),
      ],
    },
    {
      title: marginalBTitle,
      blocks: [
        tableTitle(marginalBTitle),
        makeTable(
          [twa.factorBName, "N", "Mean", "SD"],
          twa.marginalB.map((m: any) => [m.level, String(m.n), fmt(m.mean), fmt(m.sd)]),
          true
        ),
        spacer(),
      ],
    },
  ];
}

// ---- Mediation analysis (Sobel test) ----
export function buildMediationTables(med: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const pathsTitle = `Table ${tableNumber}. Mediation Path Coefficients`;
  const sobelTitle = `Table ${tableNumber + 1}. Sobel Test for Indirect Effect`;

  const pathHeaders = ["Path", "Coefficient", "SE", "t", "p"];
  const pathRows = [
    ["a (Predictor -> Mediator)", fmt(med.pathA.coefficient), fmt(med.pathA.se), fmt(med.pathA.t), fmtP(med.pathA.p)],
    ["b (Mediator -> Outcome)", fmt(med.pathB.coefficient), fmt(med.pathB.se), fmt(med.pathB.t), fmtP(med.pathB.p)],
    ["c' (Direct Effect)", fmt(med.pathCPrime.coefficient), fmt(med.pathCPrime.se), fmt(med.pathCPrime.t), fmtP(med.pathCPrime.p)],
    ["c (Total Effect)", fmt(med.totalEffect.coefficient), fmt(med.totalEffect.se), fmt(med.totalEffect.t), fmtP(med.totalEffect.p)],
  ];

  const sobelHeaders = ["Indirect Effect (a*b)", "Sobel SE", "Sobel Z", "Sobel p", "Proportion Mediated"];
  const sobelRows = [
    [
      fmt(med.indirectEffect),
      fmt(med.sobelSE),
      fmt(med.sobelZ),
      fmtP(med.sobelP),
      med.proportionMediated !== null ? fmt(med.proportionMediated * 100, 1) + "%" : "—",
    ],
  ];

  return [
    { title: pathsTitle, blocks: [tableTitle(pathsTitle), makeTable(pathHeaders, pathRows, true), spacer()] },
    { title: sobelTitle, blocks: [tableTitle(sobelTitle), makeTable(sobelHeaders, sobelRows, false), spacer()] },
  ];
}

// ---- Logistic regression ----
export function buildLogisticTables(log: any, tableNumber: number, citationStyle?: CitationStyle): TableGroup[] {
  const makeTable = citationStyle
    ? (h: string[], r: string[][], f?: boolean) => makeTableStyled(h, r, citationStyle, f)
    : baseMakeTable;
  const fitTitle = `Table ${tableNumber}. Logistic Regression Model Fit for ${log.dvName ?? ""}`;
  const coefTitle = `Table ${tableNumber + 1}. Logistic Regression Coefficients`;
  const classTitle = `Table ${tableNumber + 2}. Classification Table`;

  return [
    {
      title: fitTitle,
      blocks: [
        tableTitle(fitTitle),
        makeTable(
          ["N", "-2 Log Likelihood", "Chi-Square", "df", "p", "McFadden R²"],
          [[String(log.n), fmt(log.deviance), fmt(log.chiSq), fmt(log.df, 0), fmtP(log.p), fmt(log.mcFaddenR2)]],
          false
        ),
        spacer(),
      ],
    },
    {
      title: coefTitle,
      blocks: [
        tableTitle(coefTitle),
        makeTable(
          ["Predictor", "B", "SE", "z", "p", "Odds Ratio"],
          log.coefficients.map((c: any) => [c.name, fmt(c.B), fmt(c.SE), fmt(c.z), fmtP(c.p), fmt(c.oddsRatio)]),
          true
        ),
        spacer(),
      ],
    },
    {
      title: classTitle,
      blocks: [
        tableTitle(classTitle),
        makeTable(
          ["", "Predicted Negative", "Predicted Positive"],
          [
            ["Actual Negative", String(log.classification.trueNeg), String(log.classification.falsePos)],
            ["Actual Positive", String(log.classification.falseNeg), String(log.classification.truePos)],
          ],
          true
        ),
        spacer(),
        tableTitle(`Overall Accuracy: ${fmt(log.classification.accuracy * 100, 1)}%`),
      ],
    },
  ];
}
