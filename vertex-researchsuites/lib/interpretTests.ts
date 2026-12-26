type R = any
const ok = (...v: any[]) => v.every((x) => Number.isFinite(x))
const num = (v: number) => v.toFixed(3)
const unit = (v: number) => num(v).replace(/^(-?)0\./, '$1.')
const pText = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + unit(p))
const verdict = (p: number) => (p < 0.05 ? 'statistically significant' : 'not statistically significant')
const size = (v: number, s: number, m: number, l: number) => (v >= l ? 'large' : v >= m ? 'medium' : v >= s ? 'small' : 'negligible')
const REVIEW = 'This result could not be interpreted because a required value is missing or invalid. Please check the data.'

export function tTestText(dv: string, a: string, b: string, x: R) {
  const unequal = x?.levene?.p < 0.05
  const t = unequal ? x?.unequalVariances : x?.equalVariances
  const g = x?.group1, h = x?.group2
  if (!ok(x?.levene?.p, t?.t, t?.df, t?.p, g?.n, g?.mean, g?.sd, h?.n, h?.mean, h?.sd)) return REVIEW
  const sd = Math.sqrt(((g.n - 1) * g.sd ** 2 + (h.n - 1) * h.sd ** 2) / (g.n + h.n - 2))
  const d = Math.abs(g.mean - h.mean) / sd
  if (!ok(d)) return REVIEW
  return [
    `An independent-samples t-test compared ${dv} between ${a} (M = ${num(g.mean)}, SD = ${num(g.sd)}, n = ${g.n}) and ${b} (M = ${num(h.mean)}, SD = ${num(h.sd)}, n = ${h.n}).`,
    `Levene's test ${unequal ? 'indicated unequal variances, so the Welch result is reported' : 'did not indicate unequal variances, so equal variances were assumed'}.`,
    `The difference was ${verdict(t.p)}, t(${Number.isInteger(t.df) ? t.df : num(t.df)}) = ${num(t.t)}, ${pText(t.p)}.`,
    `The effect size was ${size(d, 0.2, 0.5, 0.8)} (Cohen's d = ${num(d)}).`,
    t.p < 0.05 ? `${g.mean > h.mean ? a : b} therefore scored significantly higher on ${dv}.` : `There is insufficient evidence that the two groups differ on ${dv}.`,
  ].join(' ')
}

export function pairedText(a: string, b: string, x: R) {
  if (!ok(x?.n, x?.before?.mean, x?.before?.sd, x?.after?.mean, x?.after?.sd, x?.t, x?.df, x?.p, x?.meanDiff, x?.sdDiff)) return REVIEW
  const d = Math.abs(x.meanDiff) / x.sdDiff
  if (!ok(d)) return REVIEW
  return [
    `A paired-samples t-test compared ${a} and ${b} for the same respondents (N = ${x.n}).`,
    `The mean was ${num(x.before.mean)} (SD = ${num(x.before.sd)}) for ${a} and ${num(x.after.mean)} (SD = ${num(x.after.sd)}) for ${b}.`,
    `The difference was ${verdict(x.p)}, t(${x.df}) = ${num(x.t)}, ${pText(x.p)}.`,
    `The effect size was ${size(d, 0.2, 0.5, 0.8)} (Cohen's dz = ${num(d)}).`,
    x.p < 0.05 ? `Scores were therefore significantly higher for ${x.after.mean > x.before.mean ? b : a}.` : 'There is insufficient evidence of a difference between the two measures.',
  ].join(' ')
}

export function mannWhitneyText(dv: string, a: string, b: string, x: R) {
  const g = x?.group1, h = x?.group2
  if (!ok(x?.u, x?.z, x?.p, g?.n, g?.median, g?.rankSum, h?.n, h?.median, h?.rankSum)) return REVIEW
  const r = Math.abs(x.z) / Math.sqrt(g.n + h.n)
  const m1 = g.rankSum / g.n, m2 = h.rankSum / h.n
  return [
    `A Mann-Whitney U test compared ${dv} between ${a} (n = ${g.n}) and ${b} (n = ${h.n}).`,
    `The medians were ${num(g.median)} and ${num(h.median)}, with mean ranks of ${num(m1)} and ${num(m2)} respectively.`,
    `The difference was ${verdict(x.p)}, U = ${num(x.u)}, Z = ${num(x.z)}, ${pText(x.p)}.`,
    `The effect size was ${size(r, 0.1, 0.3, 0.5)} (r = ${unit(r)}).`,
    x.p < 0.05 ? `${m1 > m2 ? a : b} therefore tended to have higher ${dv} scores.` : `There is insufficient evidence that the two groups differ on ${dv}.`,
  ].join(' ')
}

export function wilcoxonText(a: string, b: string, x: R) {
  if (!ok(x?.n, x?.nExcludedZero, x?.wPlus, x?.wMinus, x?.w, x?.z, x?.p)) return REVIEW
  const r = Math.abs(x.z) / Math.sqrt(x.n)
  return [
    `A Wilcoxon signed-rank test compared ${a} and ${b} using ${x.n} non-zero paired differences (${x.nExcludedZero} zero differences were excluded).`,
    `The sum of positive ranks was ${num(x.wPlus)} and the sum of negative ranks was ${num(x.wMinus)}.`,
    `The difference was ${verdict(x.p)}, W = ${num(x.w)}, Z = ${num(x.z)}, ${pText(x.p)}.`,
    `The effect size was ${size(r, 0.1, 0.3, 0.5)} (r = ${unit(r)}).`,
    x.p < 0.05 ? 'The two measures therefore differ significantly.' : 'There is insufficient evidence of a difference between the two measures.',
  ].join(' ')
}

export function anovaText(dv: string, factor: string, x: R) {
  if (!ok(x?.k, x?.n, x?.f, x?.p, x?.dfBetween, x?.dfWithin, x?.ssBetween, x?.ssTotal)) return REVIEW
  const eta = x.ssBetween / x.ssTotal
  if (!ok(eta)) return REVIEW
  return [
    `A one-way ANOVA compared ${dv} across the ${x.k} groups of ${factor} (N = ${x.n}).`,
    `The difference among the group means was ${verdict(x.p)}, F(${x.dfBetween}, ${x.dfWithin}) = ${num(x.f)}, ${pText(x.p)}.`,
    `The effect size was ${size(eta, 0.01, 0.06, 0.14)} (eta squared = ${unit(eta)}).`,
    `${factor} accounted for ${(eta * 100).toFixed(1)}% of the variance in ${dv} in this sample.`,
    x.p < 0.05 ? 'At least one group mean differs from another; the post hoc comparisons show which pairs differ.' : 'There is insufficient evidence that the group means differ.',
  ].join(' ')
}

export function kruskalText(dv: string, factor: string, x: R) {
  if (!ok(x?.k, x?.N, x?.df, x?.h, x?.p)) return REVIEW
  const e = x.h / (x.N - 1)
  return [
    `A Kruskal-Wallis test compared ${dv} across the ${x.k} groups of ${factor} (N = ${x.N}).`,
    `The test was based on the ranks of the scores rather than their means.`,
    `The difference among the groups was ${verdict(x.p)}, H(${x.df}) = ${num(x.h)}, ${pText(x.p)}.`,
    `The effect size was epsilon squared = ${unit(e)}.`,
    x.p < 0.05 ? 'At least one group differs from another; pairwise comparisons are needed to show which.' : 'There is insufficient evidence that the groups differ.',
  ].join(' ')
}

export function chiSquareText(a: string, b: string, x: R) {
  if (!ok(x?.grandTotal, x?.nRows, x?.nCols, x?.df, x?.pearsonChiSq, x?.pearsonP, x?.cramersV, x?.minExpected, x?.pctCellsUnderFive)) return REVIEW
  const v = x.cramersV * Math.sqrt(Math.min(x.nRows, x.nCols) - 1)
  const weak = x.pctCellsUnderFive > 20 || x.minExpected < 1
  return [
    `A chi-square test of independence examined the association between ${a} and ${b} (N = ${x.grandTotal}).`,
    `The association was ${verdict(x.pearsonP)}, χ²(${x.df}) = ${num(x.pearsonChiSq)}, ${pText(x.pearsonP)}.`,
    `The strength of association was ${size(v, 0.1, 0.3, 0.5)} (Cramér's V = ${unit(x.cramersV)}).`,
    `${x.pctCellsUnderFive.toFixed(1)}% of cells had expected counts below 5 (minimum = ${num(x.minExpected)}).`,
    weak ? 'The expected-count assumption is not met, so this result should be treated with caution.'
      : x.pearsonP < 0.05 ? 'The distribution of one variable therefore differs across the categories of the other.' : 'There is insufficient evidence of an association.',
  ].join(' ')
}
