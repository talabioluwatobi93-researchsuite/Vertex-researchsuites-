type R = any
const ok = (...v: any[]) => v.every((x) => Number.isFinite(x))
const num = (v: number) => v.toFixed(3)
const unit = (v: number) => num(v).replace(/^(-?)0\./, '$1.')
const pText = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + unit(p))
const REVIEW = 'This result could not be interpreted because a required value is missing or invalid. Please check the data.'
const join = (a: string[]) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0])

export function moderationText(x: R) {
  const iv = x?.predictorName, w = x?.moderatorName, dv = x?.outcomeName, d = x?.deltaR2
  const df1 = x?.anova?.regression?.df, df2 = x?.anova?.residual?.df
  if (!iv || !w || !dv || !ok(x?.n, x?.modelSummary?.rSquared, x?.F, x?.p, df1, df2, d?.value, d?.F, d?.df1, d?.df2, d?.p)) return REVIEW
  const slopes = (x.simpleSlopes ?? []).filter((s: R) => ok(s.B, s.p)).map((s: R) => `${s.label}: B = ${num(s.B)}, ${pText(s.p)}`)
  return [
    `A moderation analysis tested whether ${w} changes the relationship between ${iv} and ${dv} (N = ${x.n}).`,
    `The overall model explained ${(x.modelSummary.rSquared * 100).toFixed(1)}% of the variance in ${dv}, F(${df1}, ${df2}) = ${num(x.F)}, ${pText(x.p)}.`,
    `Adding the interaction changed R² by ${unit(d.value)}, F(${d.df1}, ${d.df2}) = ${num(d.F)}, ${pText(d.p)}.`,
    d.p < 0.05 ? `The interaction was statistically significant, so the relationship between ${iv} and ${dv} depends on ${w}.`
      : `The interaction was not statistically significant, so there is insufficient evidence that ${w} moderates this relationship.`,
    slopes.length ? `The simple slopes of ${iv} were: ${slopes.join('; ')}.` : '',
  ].filter(Boolean).join(' ')
}

export function descriptiveText(d: R) {
  if (!d?.name || !ok(d.n, d.mean, d.sd, d.min, d.max)) return REVIEW
  return [
    `Descriptive statistics were computed for ${d.name} (N = ${d.n}).`,
    `The mean score was ${d.mean.toFixed(2)}.`,
    `The standard deviation was ${d.sd.toFixed(2)}, which shows how far scores typically fell from the mean.`,
    `Observed scores ranged from ${d.min.toFixed(2)} to ${d.max.toFixed(2)}.`,
  ].join(' ')
}

export function frequencyText(label: string, rows: { label: string; count: number }[]) {
  const total = rows.reduce((s, r) => s + r.count, 0)
  if (!rows.length || !ok(total) || total <= 0) return REVIEW
  const pct = (c: number) => `${c} (${((c / total) * 100).toFixed(1)}%)`
  const max = Math.max(...rows.map((r) => r.count))
  const min = Math.min(...rows.map((r) => r.count))
  const top = rows.filter((r) => r.count === max).map((r) => r.label)
  const low = rows.filter((r) => r.count === min).map((r) => r.label)
  return [
    `The table shows the distribution of respondents by ${label} (${total} valid responses).`,
    `The categories recorded were ${join(rows.map((r) => r.label))}.`,
    top.length > 1 ? `${join(top)} were the most frequent, with ${pct(max)} each.` : `${top[0]} was the most frequent, with ${pct(max)}.`,
    max === min ? 'All categories were equally represented.'
      : low.length > 1 ? `${join(low)} were the least frequent, with ${pct(min)} each.` : `${low[0]} was the least frequent, with ${pct(min)}.`,
  ].join(' ')
}
