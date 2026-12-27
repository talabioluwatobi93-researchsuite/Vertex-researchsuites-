type R = any
const p3 = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + p.toFixed(3).replace(/^0/, ''))

export function codeDiscussion(results: R, hypotheses: R): string {
  const list: R[] = Array.isArray(hypotheses) ? hypotheses : String(hypotheses ?? '').split('\n').map((x) => x.replace(/^\s*H\d+\s*[:.)-]\s*/i, '').trim()).filter(Boolean)
  const regs: R[] = [results?.regression, ...(results?.regression_runs ?? [])].filter(Boolean)
  const matrix: R[] = results?.correlation?.matrix ?? []
  return list.map((h, i) => {
    const s = String(typeof h === 'string' ? h : h?.statement ?? h?.text ?? h?.hypothesis ?? '').trim()
    const low = s.toLowerCase()
    const has = (n: string) => !!n && low.includes(String(n).toLowerCase())
    const isNull = /\b(no|not)\b/.test(low)
    const manual = `H${i + 1}: ${s} (Check manually): This hypothesis could not be safely matched to one result. Please compare it with the relevant table.`
    if (/moderat|mediat|differ/.test(low)) return manual
    const decide = (p: number, sign: number, evidence: string) => {
      if (!Number.isFinite(p) || p === 0.05) return manual
      const sig = p < 0.05
      const wrongWay = (/\bnegative/.test(low) && sign > 0) || (/\bpositive/.test(low) && sign < 0)
      const verdict = isNull ? (sig ? 'Null hypothesis rejected' : 'Null hypothesis not rejected') : sig && !wrongWay ? 'Supported' : 'Not supported'
      return `H${i + 1}: ${s} (${verdict}): ${evidence} The result was ${sig ? '' : 'not '}statistically significant at the .05 level.`
    }
    const names = matrix.map((m) => m.name).filter(has)
    if (/relationship|correlat|associat/.test(low) && names.length === 2) {
      const a = matrix.findIndex((m) => m.name === names[0])
      const b = matrix.findIndex((m) => m.name === names[1])
      const c = matrix[a]?.cells?.[b]
      if (!c || !Number.isFinite(c.r)) return manual
      const size = Math.abs(c.r) >= 0.5 ? 'strong' : Math.abs(c.r) >= 0.3 ? 'moderate' : Math.abs(c.r) >= 0.1 ? 'weak' : 'negligible'
      return decide(c.p, c.r, `There was a ${size} ${c.r < 0 ? 'negative' : 'positive'} correlation between ${names[0]} and ${names[1]}, r = ${c.r.toFixed(3)}, ${p3(c.p)}.`)
    }
    for (const g of regs) {
      const key = String(g.dvName).toLowerCase().split(' ')[0]
      const near = key.length > 5 && low.includes(key) && !matrix.some((m) => m.name !== g.dvName && String(m.name).toLowerCase().startsWith(key))
      if (!has(g.dvName) && !near) continue
      const ivs: string[] = (g.ivNames ?? []).filter(has)
      if (ivs.length === 1) {
        const c = (g.coefficients ?? []).find((x: R) => x.name === ivs[0])
        if (c && Number.isFinite(c.B)) return decide(c.p, c.B, `In the regression predicting ${g.dvName}, ${c.name} had B = ${c.B.toFixed(3)}, t = ${Number(c.t).toFixed(3)}, ${p3(c.p)}.`)
      }
      if (ivs.length > 1 && ivs.length === g.ivNames.length) {
        const f = g.anova, m = g.modelSummary
        if (Number.isFinite(f?.F)) return decide(f.p, 0, `The predictors jointly explained ${(m.rSquared * 100).toFixed(1)}% of the variance in ${g.dvName}, F(${m.df1}, ${m.df2}) = ${f.F.toFixed(3)}, ${p3(f.p)}.`)
      }
    }
    return manual
  }).join('\n')
}
