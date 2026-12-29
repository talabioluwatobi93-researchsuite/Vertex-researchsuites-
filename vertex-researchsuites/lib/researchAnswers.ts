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
      if (sig && !nul && (/\b(higher|lower|more|less|greater|better|worse|increas|decreas|improv|reduc)/.test(low) || (sign === 0 && /\b(positive|negative)/.test(low)))) return 'Significant, but check the direction in the table before concluding.'
      if (question) return sig ? 'Yes.' : 'No clear evidence.'
      if (nul) return sig ? 'Null hypothesis rejected.' : 'Null hypothesis not rejected.'
      const wrong = (/\bnegative/.test(low) && sign > 0) || (/\bpositive/.test(low) && sign < 0)
      return sig && !wrong ? 'Supported.' : 'Not supported.'
    }
    const out = (lines: string[]) => ({ heading: text, lines })
    const missing = out(['Not answered: the matching ' + x.test + ' was not run. Run it with ' + ivs.join(' and ') + ' and ' + dv + '.'])

    if (x.test === 'paired' || x.test === 'wilcoxon') {
      const r = results[x.test]
      if (!r || r.group1Name !== ivs[0] || r.group2Name !== dv || !Number.isFinite(r.p)) return missing
      const sig = r.p < 0.05
      const isP = x.test === 'paired'
      return out([
        'Answer: ' + verdict(sig, 0) + ' ' + ivs[0] + ' and ' + dv + (sig ? ' differed' : ' did not differ') + ' significantly, ' + (isP ? 't(' + r.df + ') = ' + r.t.toFixed(3) : 'W = ' + r.w + ', Z = ' + r.z.toFixed(3)) + ', ' + pv(r.p) + '.',
        isP ? 'Averages: ' + ivs[0] + ' ' + r.before.mean.toFixed(2) + ', ' + dv + ' ' + r.after.mean.toFixed(2) + '.' : 'This compares ranks, not averages.',
        'Why this test: ' + (isP ? 'a paired t-test' : 'the Wilcoxon test') + ' compares two measures from the same respondents.',
      ])
    }

    if (x.test === 'mannwhitney' || x.test === 'kruskalwallis') {
      const runs: any[] = [results[x.test], ...(results[x.test + '_runs'] || [])]
      const r = runs.find((r: any) => r && r.groupVariableName === ivs[0] && r.outcomeVariableName === dv)
      if (!r || !Number.isFinite(r.p)) return missing
      const sig = r.p < 0.05
      const isM = x.test === 'mannwhitney'
      return out([
        'Answer: ' + verdict(sig, 0) + ' ' + dv + (sig ? ' differed' : ' did not differ') + ' significantly by ' + ivs[0] + ', ' + (isM ? 'U = ' + r.u + ', Z = ' + r.z.toFixed(3) : 'H(' + r.df + ') = ' + r.h.toFixed(3)) + ', ' + pv(r.p) + '.',
        'Why this test: ' + (isM ? 'Mann-Whitney compares the ranks of two groups.' : 'Kruskal-Wallis compares the ranks of three or more groups.'),
      ])
    }

    if (x.test === 'twowayanova') {
      const r = results.twowayanova
      const factors = [r?.factorAName, r?.factorBName]
      if (!r || r.outcomeVariableName !== dv || !ivs.every((v) => factors.includes(v))) return missing
      const rows = (r.anovaTable || []).slice(0, 3)
      if (rows.length < 3 || !rows.every((w: any) => Number.isFinite(w.p) && Number.isFinite(w.F))) return missing
      return out([
        ...rows.map((w: any) => w.source + ': ' + (w.p < 0.05 ? 'significant' : 'not significant') + ' effect on ' + dv + ', F = ' + w.F.toFixed(3) + ', ' + pv(w.p) + '.'),
        'Why this test: two-way ANOVA checks the effect of two groupings, and their combination, on one outcome.',
      ])
    }

    if (x.test === 'chisquare') {
      const r = results.chisquare
      const names = [r?.rowVariableName, r?.colVariableName]
      if (!r || !names.includes(ivs[0]) || !names.includes(dv) || !Number.isFinite(r.pearsonP)) return missing
      const sig = r.pearsonP < 0.05
      return out([
        'Answer: ' + verdict(sig, 0) + ' ' + ivs[0] + ' and ' + dv + (sig ? ' were' : ' were not') + ' significantly associated, chi-square(' + r.df + ') = ' + r.pearsonChiSq.toFixed(3) + ', ' + pv(r.pearsonP) + ', Cramer\'s V = ' + r.cramersV.toFixed(3) + '.',
        r.pctCellsUnderFive > 20 ? 'Caution: more than 20% of cells have an expected count under 5, so this result may not be reliable.' : 'Why this test: chi-square checks whether two groupings are associated.',
      ])
    }

    if (x.test === 'mediation' || x.test === 'moderation') {
      const med = x.test === 'mediation'
      const mid = name(x.midId)
      const runs: any[] = [results[x.test], ...(results[x.test + '_runs'] || [])]
      const r = runs.find((r: any) => r && r.predictorName === ivs[0] && (med ? r.mediatorName : r.moderatorName) === mid && r.outcomeName === dv)
      if (!r) return missing
      if (med) {
        if (!Number.isFinite(r.sobelP) || !Number.isFinite(r.indirectEffect)) return missing
        const sig = r.sobelP < 0.05
        const kind = r.pathCPrime?.p < 0.05 ? 'The direct effect is also significant, which points to partial mediation.' : 'The direct effect is not significant, which is consistent with full mediation.'
        return out([
          'Answer: ' + verdict(sig, 0) + ' ' + mid + (sig ? ' significantly mediated' : ' did not significantly mediate') + ' the effect of ' + ivs[0] + ' on ' + dv + ', indirect effect = ' + r.indirectEffect.toFixed(3) + ', Sobel z = ' + r.sobelZ.toFixed(3) + ', ' + pv(r.sobelP) + '.',
          sig ? kind : 'This means the data do not show that the effect works through ' + mid + '.',
          'Why this test: mediation checks whether a predictor affects an outcome through a third variable. On its own it does not prove cause.',
        ])
      }
      const d = r.deltaR2
      if (!Number.isFinite(d?.p)) return missing
      const sig = d.p < 0.05
      const slopes = (r.simpleSlopes || []).map((z: any) => z.label + ': B = ' + z.B.toFixed(3) + ', ' + pv(z.p)).join('; ')
      return out([
        'Answer: ' + verdict(sig, 0) + ' ' + mid + (sig ? ' significantly moderated' : ' did not significantly moderate') + ' the effect of ' + ivs[0] + ' on ' + dv + ', change in R squared = ' + d.value.toFixed(3) + ', F = ' + d.F.toFixed(3) + ', ' + pv(d.p) + '.',
        'Effect of ' + ivs[0] + ' at each level of ' + mid + ': ' + slopes + '.',
        'Why this test: moderation checks whether the effect of a predictor changes with a third variable.',
      ])
    }

    if (x.test === 'ttest' || x.test === 'anova') {
      const runs: any[] = [results[x.test], ...(results[x.test + '_runs'] || [])]
      const r = runs.find((r: any) => r && r.groupVariableName === ivs[0] && r.outcomeVariableName === dv)
      if (!r) return missing
      const isT = x.test === 'ttest'
      const s = isT ? (r.levene?.p < 0.05 ? r.unequalVariances : r.equalVariances) : r
      if (!Number.isFinite(s?.p)) return missing
      const sig = s.p < 0.05
      const stat = isT ? 't = ' + s.t.toFixed(3) : 'F = ' + s.F.toFixed(3)
      const means = isT
        ? r.group1Label + ' (mean ' + r.group1.mean.toFixed(2) + '), ' + r.group2Label + ' (mean ' + r.group2.mean.toFixed(2) + ')'
        : r.groupStats.map((g: any) => g.label + ' (mean ' + g.mean.toFixed(2) + ')').join(', ')
      return out([
        'Answer: ' + verdict(sig, 0) + ' ' + dv + (sig ? ' differed' : ' did not differ') + ' significantly by ' + ivs[0] + ', ' + stat + ', ' + pv(s.p) + '.',
        'Group averages: ' + means + '.',
        'Why this test: ' + (isT ? 'a t-test compares the averages of two groups.' : 'ANOVA compares the averages of three or more groups.'),
      ])
    }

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
