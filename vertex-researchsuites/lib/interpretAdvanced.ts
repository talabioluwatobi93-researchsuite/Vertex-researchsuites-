type R = any
const ok = (...v: any[]) => v.every((x) => Number.isFinite(x))
const num = (v: number) => v.toFixed(3)
const unit = (v: number) => num(v).replace(/^(-?)0\./, '$1.')
const pText = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + unit(p))
const sig = (p: number) => (p < 0.05 ? 'statistically significant' : 'not statistically significant')
const REVIEW = 'This result could not be interpreted because a required value is missing or invalid. Please check the data.'

export function logisticText(dv: string, x: R) {
  const rows = (x?.coefficients ?? []).filter((c: R) => !/^\(?(constant|intercept)\)?$/i.test(c.name))
  if (!ok(x?.n) || !rows.length) return REVIEW
  if (!x.converged) return 'The logistic regression did not converge, so its estimates are not reliable and should not be reported. Please check the data and predictors.'
  return rows.map((c: R) => {
    if (!ok(c.B, c.SE, c.z, c.p, c.oddsRatio)) return `${c.name}: ${REVIEW}`
    return [
      `A logistic regression examined whether ${c.name} predicted ${dv} (N = ${x.n}).`,
      `The coefficient was B = ${num(c.B)} (SE = ${num(c.SE)}), z = ${num(c.z)}, ${pText(c.p)}.`,
      `The odds ratio was ${num(c.oddsRatio)}.`,
      `${c.name} was ${sig(c.p)} as a predictor${rows.length > 1 ? ' when the other predictors were held constant' : ''}.`,
      c.p < 0.05 ? `Each one-unit increase was associated with the odds of the outcome being multiplied by ${num(c.oddsRatio)}.` : 'There is insufficient evidence of an association with the outcome.',
    ].join(' ')
  }).join('\n\n')
}

export function twoWayText(dv: string, a: string, b: string, x: R) {
  const one = (label: string, e: R) => {
    if (!ok(e?.f, e?.p, e?.df, e?.ss, x?.error?.df, x?.error?.ss)) return `${label}: ${REVIEW}`
    const eta = e.ss / (e.ss + x.error.ss)
    return `The effect of ${label} was ${sig(e.p)}, F(${e.df}, ${x.error.df}) = ${num(e.f)}, ${pText(e.p)}, partial eta squared = ${unit(eta)}.`
  }
  const p = x?.interaction?.p
  if (!ok(x?.n, p)) return REVIEW
  return [
    `A two-way ANOVA examined the effects of ${a} and ${b} on ${dv} (N = ${x.n}).`,
    one(a, x.factorA),
    one(b, x.factorB),
    one(`the ${a} by ${b} interaction`, x.interaction),
    p < 0.05 ? `The effect of ${a} therefore depends on the level of ${b}, so the main effects should not be read on their own.` : `There is insufficient evidence that the effect of ${a} depends on the level of ${b}.`,
  ].join(' ')
}

export function mediationText(iv: string, med: string, dv: string, x: R) {
  const a = x?.pathA, b = x?.pathB, c = x?.totalEffect, d = x?.pathCPrime
  if (!ok(x?.n, a?.coefficient, a?.p, b?.coefficient, b?.p, c?.coefficient, c?.p, d?.coefficient, d?.p, x?.indirectEffect, x?.sobelZ, x?.sobelP)) return REVIEW
  const indirect = x.sobelP < 0.05
  return [
    `A mediation analysis tested whether ${med} mediates the relationship between ${iv} and ${dv} (N = ${x.n}).`,
    `The path from ${iv} to ${med} was B = ${num(a.coefficient)}, ${pText(a.p)}, and from ${med} to ${dv} was B = ${num(b.coefficient)}, ${pText(b.p)}.`,
    `The total effect was B = ${num(c.coefficient)}, ${pText(c.p)}, and the direct effect was B = ${num(d.coefficient)}, ${pText(d.p)}.`,
    `The indirect effect was ${num(x.indirectEffect)}, which was ${sig(x.sobelP)} (Sobel Z = ${num(x.sobelZ)}, ${pText(x.sobelP)}).`,
    !indirect ? 'There is therefore insufficient evidence of mediation.'
      : d.p < 0.05 ? 'The results are consistent with partial mediation.' : 'The results are consistent with mediation through this variable, as the direct effect was not significant.',
  ].join(' ')
}
