const ok = (...v: number[]) => v.every(Number.isFinite)
const num = (v: number) => v.toFixed(3)
const unit = (v: number) => num(v).replace(/^(-?)0\./, '$1.')
const pText = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + unit(p))
const REVIEW = 'This result could not be interpreted because a required value is missing or invalid. Please check the data.'

export function correlationText(a: string, b: string, c: { r: number; p: number; n: number; df: number }) {
  if (!ok(c.r, c.p, c.n, c.df)) return REVIEW
  const size = Math.abs(c.r)
  const strength = size >= 0.5 ? 'strong' : size >= 0.3 ? 'moderate' : size >= 0.1 ? 'weak' : 'negligible'
  const direction = c.r > 0 ? 'positive' : c.r < 0 ? 'negative' : 'zero'
  const sig = c.p < 0.05
  return [
    `A Pearson correlation was computed to examine the relationship between ${a} and ${b} (N = ${c.n}).`,
    `The result showed a ${strength} ${direction} correlation, r(${c.df}) = ${unit(c.r)}, ${pText(c.p)}.`,
    `The relationship is ${sig ? '' : 'not '}statistically significant at the .05 level.`,
    `The two variables share ${(c.r * c.r * 100).toFixed(1)}% of their variance in this sample.`,
    !sig ? 'There is therefore insufficient evidence of a linear relationship between them.'
      : `Higher ${a} scores were therefore associated with ${c.r > 0 ? 'higher' : 'lower'} ${b} scores; this does not establish causation.`,
  ].join(' ')
}

export function regressionModelText(dv: string, m: { n: number; multipleR: number; rSquared: number; adjRSquared: number; F: number; fP: number; dfRegression: number; dfResidual: number; ivNames: string[] }) {
  if (!ok(m.n, m.multipleR, m.rSquared, m.adjRSquared, m.F, m.fP, m.dfRegression, m.dfResidual)) return REVIEW
  const sig = m.fP < 0.05
  return [
    `A linear regression was conducted to predict ${dv} from ${m.ivNames.join(', ')} (N = ${m.n}).`,
    `The model produced R = ${unit(m.multipleR)} and R² = ${unit(m.rSquared)}, with adjusted R² = ${unit(m.adjRSquared)}.`,
    `This means the model accounts for ${(m.rSquared * 100).toFixed(1)}% of the variance in ${dv}.`,
    `The overall model was ${sig ? '' : 'not '}statistically significant, F(${m.dfRegression}, ${m.dfResidual}) = ${num(m.F)}, ${pText(m.fP)}.`,
    sig ? 'The predictors, taken together, therefore significantly predict the outcome.'
      : 'There is therefore insufficient evidence that the predictors, taken together, predict the outcome.',
  ].join(' ')
}

export function coefficientText(dv: string, m: { coefficients: number[]; tStats: number[]; pValues: number[]; betas: number[]; dfResidual: number; ivNames: string[] }) {
  const k = m.ivNames.length
  const shift = m.coefficients.length - k
  const betaShift = m.betas.length - k
  return m.ivNames.map((name, i) => {
    const B = m.coefficients[i + shift], t = m.tStats[i + shift], p = m.pValues[i + shift], beta = m.betas[i + betaShift]
    if (!ok(B, t, p, beta)) return `${name}: ${REVIEW}`
    const others = k > 1 ? ', holding the other predictors constant' : ''
    const head = `${name}: B = ${num(B)}, β = ${num(beta)}, t(${m.dfResidual}) = ${num(t)}, ${pText(p)}.`
    return p < 0.05
      ? `${head} It was a significant ${B > 0 ? 'positive' : 'negative'} predictor of ${dv}${others}. A one-unit increase was associated with a ${num(Math.abs(B))}-unit ${B > 0 ? 'increase' : 'decrease'} in ${dv}.`
      : `${head} It was not a significant predictor of ${dv}${others}. There is insufficient evidence of a unique association.`
  }).join(' ')
}
