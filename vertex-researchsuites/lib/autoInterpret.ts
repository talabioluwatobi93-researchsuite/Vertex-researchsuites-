// Table explanations written from the calculated results. No AI.
const ok = (v: any) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
const f = (v: any, d = 3) => (ok(v) ? Number(v).toFixed(d) : "NaN");
const P = (p: any) => (!ok(p) ? "p = NaN" : Number(p) < 0.001 ? "p < .001" : "p = " + Number(p).toFixed(3).replace(/^0/, ""));
const yes = (p: any) => ok(p) && Number(p) < 0.05;
const sg = (p: any) => (yes(p) ? "statistically significant" : "not statistically significant");
const nm = (v: any) => String(v ?? "").trim();
const list = (a: string[]) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a[a.length - 1]);
const top = (a: any[], key: (x: any) => number) => [...a].sort((x, y) => key(y) - key(x));
const means = (a: any[], label: (x: any, i: number) => any) =>
  a.map((g, i) => `${nm(label(g, i))} (M = ${f(g.mean, 2)}, SD = ${f(g.sd, 2)}, n = ${g.n})`);

function corr(labels: any[], matrix: any[], sym: string): string {
  const all: any[] = [];
  (matrix || []).forEach((row, i) => (row.cells || []).forEach((c: any, j: number) => {
    if (j > i && c && ok(c.r) && ok(c.p)) all.push({ t: `${nm(row.name)} and ${nm(labels[j])}`, r: Number(c.r), p: Number(c.p) });
  }));
  if (!all.length) return "";
  const size = (r: number) => (Math.abs(r) < 0.1 ? "very weak" : Math.abs(r) < 0.3 ? "weak" : Math.abs(r) < 0.5 ? "moderate" : "strong");
  const say = (x: any) => `${x.t} (${sym} = ${f(x.r)}, ${P(x.p)}), a ${size(x.r)} ${x.r < 0 ? "negative" : "positive"} relationship`;
  const sig = top(all.filter((x) => yes(x.p)), (x) => Math.abs(x.r));
  const not = all.filter((x) => !yes(x.p));
  let s: string;
  if (!sig.length) s = `No relationship tested is statistically significant: ${list(not.map((x) => `${x.t} (${sym} = ${f(x.r)}, ${P(x.p)})`))}.`;
  else if (all.length === 1) s = `There is a statistically significant relationship between ${say(sig[0])}.`;
  else {
    s = `${sig.length} of the ${all.length} relationships tested ${sig.length === 1 ? "is" : "are"} statistically significant. The strongest is between ${say(sig[0])}.`;
    if (sig.length > 1) s += ` The weakest significant one is between ${say(sig[sig.length - 1])}.`;
    if (not.length) s += ` No significant relationship was found for ${list(not.map((x) => x.t))}.`;
  }
  return s + " Correlation does not establish cause.";
}

function write(kind: string, d: any, title: string): string {
  const t = title.toLowerCase();
  const coef = (): any[] => (d.coefficients || []).filter((c: any) => !/constant|intercept/i.test(nm(c.name)));
  const summary = (y: any) => `The model explains ${f(Number(d.modelSummary.rSquared) * 100, 1)}% of the variance in ${nm(y)} (R = ${f(d.modelSummary.r)}, R² = ${f(d.modelSummary.rSquared)}, adjusted R² = ${f(d.modelSummary.adjRSquared)}).`;
  const model = (y: any) => `The overall model predicting ${nm(y)} is ${sg(d.anova.p)}, F(${d.anova.df1 ?? d.anova.regression?.df}, ${d.anova.df2 ?? d.anova.residual?.df}) = ${f(d.anova.F)}, ${P(d.anova.p)}.`;
  const effects = () => coef().map((c) => yes(c.p)
    ? `${nm(c.name)} is a significant ${Number(c.B) < 0 ? "negative" : "positive"} predictor (B = ${f(c.B)}, t = ${f(c.t)}, ${P(c.p)}).`
    : `${nm(c.name)} is not a significant predictor (B = ${f(c.B)}, t = ${f(c.t)}, ${P(c.p)}).`).join(" ");

  if (kind === "frequencyTables") {
    const r = top(d.rows, (x) => x.frequency);
    const share = (x: any) => `${nm(x.label)} (n = ${x.frequency}, ${f(x.percent, 1)}%)`;
    const hi = r.filter((x) => x.frequency === r[0].frequency), lo = r.filter((x) => x.frequency === r[r.length - 1].frequency);
    if (hi.length === r.length) return `Respondents are evenly distributed across ${list(r.map(share))}.`;
    return `The largest group for ${nm(d.name)} is ${list(hi.map(share))}, and the smallest is ${list(lo.map(share))}. Valid responses total ${d.nValid}, with ${d.nMissing} missing.`;
  }
  if (kind === "itemDescriptives") {
    const r = top(d.items.filter((x: any) => ok(x.mean)), (x) => x.mean);
    const item = (x: any) => `'${nm(x.label).replace(/\.$/, "")}' (M = ${f(x.mean, 2)})`;
    return `The composite mean for ${nm(d.constructName)} is ${f(d.totalMean, 2)} (SD = ${f(d.totalSD, 2)}) on a scale of ${d.scaleMin} to ${d.scaleMax}. The highest rated item is ${item(r[0])} and the lowest is ${item(r[r.length - 1])}.`;
  }
  if (kind === "descriptives") {
    const r = top(d, (x) => x.mean);
    const v = (x: any) => `${nm(x.name)} (M = ${f(x.mean, 2)}, SD = ${f(x.sd, 2)})`;
    return r.length === 1 ? `The results show ${v(r[0])}.` : `The highest mean is for ${v(r[0])} and the lowest is for ${v(r[r.length - 1])}.`;
  }
  if (kind === "correlation") {
    if (/partial/.test(t)) return corr(d.partial.labels, d.partial.matrix, "partial r");
    if (/spearman/.test(t)) return corr(d.labels, d.spearmanMatrix, "rho");
    if (/pearson/.test(t)) return corr(d.labels, d.matrix, "r");
    return "";
  }
  if (kind === "regression") {
    if (/summary/.test(t)) return summary(d.dvName);
    if (/anova/.test(t)) return model(d.dvName);
    return effects();
  }
  if (kind === "moderation") {
    const pair = `${nm(d.moderatorName)} moderates the effect of ${nm(d.predictorName)} on ${nm(d.outcomeName)}`;
    if (/slope/.test(t)) return (d.simpleSlopes || []).map((s: any) => `At ${nm(s.label)}, the effect of ${nm(d.predictorName)} is ${sg(s.p)} (B = ${f(s.B)}, ${P(s.p)}).`).join(" ");
    if (/change|interaction|delta|r²/.test(t) && !/summary/.test(t)) return `Adding the interaction changes R² by ${f(d.deltaR2.value)}, F(${d.deltaR2.df1}, ${d.deltaR2.df2}) = ${f(d.deltaR2.F)}, ${P(d.deltaR2.p)}. The result ${yes(d.deltaR2.p) ? "shows" : "does not show"} that ${pair}.`;
    if (/summary/.test(t)) return summary(d.outcomeName);
    if (/anova/.test(t)) return model(d.outcomeName);
    return effects() + (ok(d.deltaR2?.p) ? ` The interaction test (${P(d.deltaR2.p)}) ${yes(d.deltaR2.p) ? "shows" : "does not show"} that ${pair}.` : "");
  }
  if (kind === "ttest") {
    const a = nm(d.group1Label), b = nm(d.group2Label), y = nm(d.outcomeVariableName);
    const unequal = yes(d.levene?.p), e = unequal ? d.unequalVariances : d.equalVariances;
    const m = `${a} (M = ${f(d.group1.mean, 2)}, SD = ${f(d.group1.sd, 2)}, n = ${d.group1.n}) and ${b} (M = ${f(d.group2.mean, 2)}, SD = ${f(d.group2.sd, 2)}, n = ${d.group2.n})`;
    if (/group|descriptive/.test(t) && !/test/.test(t)) return `The table compares ${y} between ${m}.`;
    return `Levene's test (${P(d.levene.p)}) indicates that equal variances ${unequal ? "cannot" : "can"} be assumed. The difference in ${y} between ${m} is ${sg(e.p)}, t(${f(e.df, unequal ? 2 : 0)}) = ${f(e.t)}, ${P(e.p)}, mean difference = ${f(e.meanDiff)}.`;
  }
  if (kind === "paired") {
    const m = `${nm(d.group1Name)} (M = ${f(d.before.mean, 2)}) and ${nm(d.group2Name)} (M = ${f(d.after.mean, 2)})`;
    if (/statistic|descriptive/.test(t) && !/test/.test(t)) return `The table compares ${m} across ${d.n} pairs.`;
    return `The paired difference between ${m} is ${sg(d.p)}, t(${d.df}) = ${f(d.t)}, ${P(d.p)}, mean difference = ${f(d.meanDiff)}.`;
  }
  if (kind === "mannwhitney") {
    const m = `${nm(d.group1Label)} (median = ${f(d.group1.median, 2)}, n = ${d.group1.n}) and ${nm(d.group2Label)} (median = ${f(d.group2.median, 2)}, n = ${d.group2.n})`;
    if (/rank/.test(t) && !/test/.test(t)) return `The table ranks ${nm(d.outcomeVariableName)} for ${m}.`;
    return `The difference in ${nm(d.outcomeVariableName)} between ${m} is ${sg(d.p)}, U = ${f(d.u, 1)}, z = ${f(d.z)}, ${P(d.p)}.`;
  }
  if (kind === "wilcoxon") return `The difference between ${nm(d.group1Name)} and ${nm(d.group2Name)} is ${sg(d.p)}, W = ${f(d.w, 1)}, z = ${f(d.z)}, ${P(d.p)}, based on ${d.n} pairs.`;
  if (kind === "anova") {
    const y = nm(d.outcomeVariableName), g = nm(d.groupVariableName);
    if (/descriptive|group stat|means/.test(t)) return `${y} by ${g}: ${list(means(d.groupStats, (x) => x.label))}.`;
    if (/tukey|post/.test(t)) {
      const s = (d.tukey || []).filter((x: any) => yes(x.p));
      return s.length ? `Post hoc comparisons show significant differences between ${list(s.map((x: any) => `${nm(x.groupA)} and ${nm(x.groupB)} (mean difference = ${f(x.meanDiff)}, ${P(x.p)})`))}.` : "Post hoc comparisons show no significant difference between any pair of groups.";
    }
    return `The difference in ${y} across ${g} groups is ${sg(d.p)}, F(${d.dfBetween}, ${d.dfWithin}) = ${f(d.F)}, ${P(d.p)}, eta squared = ${f(Number(d.ssBetween) / Number(d.ssTotal))}.`;
  }
  if (kind === "twowayanova") {
    const y = nm(d.outcomeVariableName);
    if (/descriptive|cell/.test(t)) return `${y} by cell: ${list(means(d.cellStats, (c) => `${c.factorALevel} with ${c.factorBLevel}`))}.`;
    if (/marginal/.test(t)) return `${y} by ${nm(d.factorAName)}: ${list(means(d.marginalA, (x) => x.level))}. By ${nm(d.factorBName)}: ${list(means(d.marginalB, (x) => x.level))}.`;
    const err = d.anovaTable.find((r: any) => /error|residual|within/i.test(r.source));
    return d.anovaTable.filter((r: any) => ok(r.F) && !/intercept|model|error|residual|total/i.test(r.source))
      .map((r: any) => `The effect of ${nm(r.source)} on ${y} is ${sg(r.p)}, F(${r.df}, ${err?.df}) = ${f(r.F)}, ${P(r.p)}.`).join(" ");
  }
  if (kind === "chisquare") {
    const a = nm(d.rowVariableName), b = nm(d.colVariableName);
    if (/cross|contingency/.test(t)) return `The table shows the observed counts of ${a} by ${b} for ${d.grandTotal} cases.`;
    return `The association between ${a} and ${b} is ${sg(d.pearsonP)}, χ²(${d.df}) = ${f(d.pearsonChiSq)}, ${P(d.pearsonP)}, Cramer's V = ${f(d.cramersV)}.` +
      (Number(d.cellsUnderFive) > 0 ? ` ${d.cellsUnderFive} of ${d.totalCells} cells have expected counts below 5, so this result should be read with caution.` : "");
  }
  if (kind === "kruskalwallis") {
    const g = d.groups.map((x: any, i: number) => `${nm(d.groupLabels?.[i] ?? x.label)} (median = ${f(x.median, 2)}, mean rank = ${f(x.meanRank, 2)}, n = ${x.n})`);
    if (/rank/.test(t) && !/test/.test(t)) return `${nm(d.outcomeVariableName)} by group: ${list(g)}.`;
    return `The difference in ${nm(d.outcomeVariableName)} across ${nm(d.groupVariableName)} groups is ${sg(d.p)}, H(${d.df}) = ${f(d.h)}, ${P(d.p)}.`;
  }
  if (kind === "mediation") {
    const path = (x: any) => `${f(x.coefficient)} (t = ${f(x.t)}, ${P(x.p)})`;
    const kindOf = !yes(d.sobelP) ? "does not support mediation" : yes(d.pathCPrime.p) ? "is consistent with partial mediation" : "is consistent with full mediation";
    return `The path from predictor to mediator is ${path(d.pathA)}, and from mediator to outcome is ${path(d.pathB)}. The total effect is ${path(d.totalEffect)} and the direct effect is ${path(d.pathCPrime)}. The indirect effect is ${f(d.indirectEffect)} (Sobel z = ${f(d.sobelZ)}, ${P(d.sobelP)}), which ${kindOf}.`;
  }
  if (kind === "logistic") {
    if (/classif/.test(t)) { const a = Number(d.classification.accuracy); return `The model correctly classifies ${f(a <= 1 ? a * 100 : a, 1)}% of cases.`; }
    if (/coefficient|variables|equation|odds/.test(t)) return coef().map((c) => `${nm(c.name)} is ${yes(c.p) ? "a significant" : "not a significant"} predictor of ${nm(d.dvName)} (odds ratio = ${f(c.oddsRatio)}, ${P(c.p)}).`).join(" ");
    return `The logistic model predicting ${nm(d.dvName)} is ${sg(d.p)}, χ²(${d.df}) = ${f(d.chiSq)}, ${P(d.p)}, McFadden R² = ${f(d.mcFaddenR2)}, n = ${d.n}.`;
  }
  return "";
}

export function autoInterpret(group: any, results: any): string {
  const title = String(group?.title ?? "");
  if (/pilot/i.test(title)) return "These reliability coefficients come from the pilot study and were supplied by the researcher. They were not calculated from the main dataset.";
  let text = "";
  try {
    const m = /^(\w+) run (.+)$/.exec(String(group?.source ?? ""));
    const kind = m ? m[1] : String(group?.source ?? "");
    let d: any = m ? (results?.[m[1] + "_runs"] || []).find((r: any) => String(r.run) === m[2]) : results?.[kind];
    if ((kind === "frequencyTables" || kind === "itemDescriptives") && Array.isArray(d)) d = d[group.srcIndex];
    if (d) text = write(kind, d, title);
  } catch (e) {
    console.error("autoInterpret failed for", title, e);
  }
  // Never print a half-filled sentence
  return !text || /NaN|undefined|null|\[object/.test(text) ? "The values for this analysis are presented in the table above." : text;
}
