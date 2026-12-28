const pv = (p: number) => (p < 0.001 ? 'p < .001' : 'p = ' + p.toFixed(3).replace(/^0/, ''))
const bare = (t: string) => String(t || '').replace(/^\s*(H|RQ)?\s*\d+\s*[:.)-]\s*/i, '').trim()

export function confirmedItems(session: any): any[] {
  return (session?.research_framework?.suggestions?.items || []).filter((x: any) => x.confirmed && x.test)
}

export function dropAnswered(coded: string, items: any[]): string {
  return String(coded || '').split('\n').filter((l) => !items.some((x) => l.includes(bare(x.text)))).join('\n')
}

export function researchAnswers(session: any, titles: string[]): { heading: string; lines: string[] }[] {
  const results = session?.results || {}
  const name = (id: string) => (session?.constructs || []).find((c: any) => c.id === id)?.name
  const tables = (ends: string[]) => {
    const n = titles.filter((t) => ends.some((e) => String(t).endsWith(e))).map((t) => String(t).match(/^Table (\d+)/)?.[1]).filter(Boolean)
    return !n.length ? '' : n.length === 1 ? ' (Table ' + n[0] + ')' : ' (Tables ' + n.join(', ') + ')'
  }
  return confirmedItems(session).map((x: any) => {
    const text = bare(x.text)
    const low = text.toLowerCase()
    const question = /\?$/.test(text) || /^(what|how|does|do|is|are|to what|which|can|will)\b/.test(low)
    const nul = !question && /\b(no|not)\b/.test(low)
    const ivs: string[] = (x.predictorIds || []).map(name)
    const dv = name(x.outcomeId)
    const verdict = (sig: boolean, sign: number) => {
      if (question) return sig ? 'Yes.' : 'No clear evidence.'
      if (nul) return sig ? 'Null hypothesis rejected.' : 'Null hypothesis not rejected.'
      const wrong = (/\bnegative/.test(low) && sign > 0) || (/\bpositive/.test(low) && sign < 0)
      return sig && !wrong ? 'Supported.' : 'Not supported.'
    }
    const out = (lines: string[]) => ({ heading: text, lines })
    const missing = out(['Not answered: the matching ' + x.test + ' was not run. Run it with ' + ivs.join(' and ') + ' and ' + dv + '.'])

    if (x.test === 'correlation') {
      const m: any[] = results.correlation?.matrix || []
      const a = m.findIndex((r) => r.name === ivs[0])
      const b = m.findIndex((r) => r.name === dv)
      const c = m[a]?.cells?.[b]
      if (!c || !Number.isFinite(c.r) || !Number.isFinite(c.p)) return missing
      const sig = c.p < 0.05
      const size = Math.abs(c.r) >= 0.5 ? 'strong' : Math.abs(c.r) >= 0.3 ? 'moderate' : Math.abs(c.r) >= 0.1 ? 'weak' : 'negligible'
      return out([
        'Answer' + tables(['Pearson Correlation Matrix']) + ': ' + verdict(sig, c.r) + ' The relationship between ' + ivs[0] + ' and ' + dv + ' was ' + size + ' and ' + (c.r < 0 ? 'negative' : 'positive') + ', r = ' + c.r.toFixed(3) + ', ' + pv(c.p) + (sig ? '.' : ', which is not statistically significant.'),
        sig ? 'This means respondents who scored higher on ' + ivs[0] + ' also tended to score ' + (c.r < 0 ? 'lower' : 'higher') + ' on ' + dv + '.' : 'This means the data do not show a clear link between the two.',
        'Why this test: Pearson correlation measures how two scores move together. It does not show that one causes the other.',
      ])
    }

    const models: any[] = [results.regression, ...(results.regression_runs || []).map((r: any) => ({ ...r, label: r.dvName + ' (Run ' + r.run + ')' }))].filter((g) => g && g.dvName === dv)
    const exact = models.find((g) => g.ivNames?.length === ivs.length && ivs.every((v) => g.ivNames.includes(v)))
    const g = exact || (ivs.length === 1 ? models.find((m) => m.ivNames?.includes(ivs[0])) : null)
    if (!g) return missing
    const label = g.label || g.dvName
    const where = tables(['Model Summary for ' + label, 'ANOVA for ' + label, 'Regression Coefficients for ' + label])
    const why = 'Why this test: regression shows how well one or more variables predict an outcome. On its own it does not prove cause.'
    if (ivs.length === 1) {
      const c = (g.coefficients || []).find((k: any) => k.name === ivs[0])
      if (!c || !Number.isFinite(c.p)) return missing
      const sig = c.p < 0.05
      const held = g.ivNames.length > 1 ? ', with the other predictors held constant' : ''
      return out([
        'Answer' + where + ': ' + verdict(sig, c.B) + ' ' + ivs[0] + (sig ? ' was' : ' was not') + ' a significant predictor of ' + dv + held + ', B = ' + c.B.toFixed(3) + ', ' + pv(c.p) + '.',
        sig ? 'This means a one-point rise in ' + ivs[0] + ' goes with a change of ' + c.B.toFixed(3) + ' points in ' + dv + held + '.' : 'This means the data do not show that ' + ivs[0] + ' helps to predict ' + dv + '.',
        why,
      ])
    }
    const f = g.anova
    if (!Number.isFinite(f?.F) || !Number.isFinite(f?.p)) return missing
    const sig = f.p < 0.05
    const pct = (g.modelSummary.rSquared * 100).toFixed(1)
    return out([
      'Answer' + where + ': ' + verdict(sig, 0) + ' Together, ' + ivs.join(' and ') + (sig ? ' significantly predicted ' : ' did not significantly predict ') + dv + ', F = ' + f.F.toFixed(3) + ', ' + pv(f.p) + '.',
      sig ? 'This means about ' + pct + '% of the differences in ' + dv + ' are explained by these variables together.' : 'This means the data do not show that these variables together help to predict ' + dv + '.',
      why,
    ])
  })
}
