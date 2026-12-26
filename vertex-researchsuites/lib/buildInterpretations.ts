import { correlationText, regressionModelText, coefficientText } from './interpretCore'
import * as T from './interpretTests'
import { logisticText, twoWayText, mediationText } from './interpretAdvanced'
import { moderationText, descriptiveText, frequencyText } from './interpretFinal'

type R = any
export type Note = { key: string; text: string }

function regression(x: R) {
  const m = x.modelSummary ?? {}
  const rows: R[] = (x.coefficients ?? []).slice(1)
  const model = regressionModelText(x.dvName, {
    n: (x.anova?.total?.df ?? NaN) + 1, multipleR: m.r, rSquared: m.rSquared, adjRSquared: m.adjRSquared,
    F: x.anova?.F, fP: x.anova?.p, dfRegression: m.df1, dfResidual: m.df2, ivNames: x.ivNames ?? [],
  })
  const coefs = coefficientText(x.dvName, {
    coefficients: rows.map((c) => c.B), tStats: rows.map((c) => c.t), pValues: rows.map((c) => c.p),
    betas: rows.map((c) => c.beta), dfResidual: m.df2, ivNames: rows.map((c) => c.name),
  })
  return model + '\n\n' + coefs
}

function twoWay(x: R) {
  const [a, b, ab, error, total] = x.anovaTable ?? []
  const effect = (e: R) => ({ ...e, f: e?.F })
  return twoWayText(x.outcomeVariableName, x.factorAName, x.factorBName, {
    n: (total?.df ?? NaN) + 1, factorA: effect(a), factorB: effect(b), interaction: effect(ab), error,
  })
}

const writers: Record<string, (x: R) => string> = {
  regression,
  logistic: (x) => logisticText(x.dvName, x),
  ttest: (x) => T.tTestText(x.outcomeVariableName, x.group1Label, x.group2Label, x),
  paired: (x) => T.pairedText(x.group1Name, x.group2Name, x),
  mannwhitney: (x) => T.mannWhitneyText(x.outcomeVariableName, x.group1Label, x.group2Label, x),
  wilcoxon: (x) => T.wilcoxonText(x.group1Name, x.group2Name, x),
  anova: (x) => T.anovaText(x.outcomeVariableName, x.groupVariableName, { ...x, f: x.F }),
  kruskalwallis: (x) => T.kruskalText(x.outcomeVariableName, x.groupVariableName, x),
  chisquare: (x) => T.chiSquareText(x.rowVariableName, x.colVariableName, { ...x, nRows: x.rowLabels?.length, nCols: x.colLabels?.length }),
  twowayanova: twoWay,
  mediation: (x) => mediationText(x.predictorName, x.mediatorName, x.outcomeName, x),
  moderation: (x) => moderationText({ ...x, F: x.F ?? x.anova?.F, p: x.p ?? x.anova?.p }),
}

export function buildInterpretations(results: R): Note[] {
  const notes: Note[] = []
  for (const d of results?.descriptives ?? []) notes.push({ key: 'descriptive: ' + d.name, text: descriptiveText(d) })
  for (const f of results?.frequencyTables ?? []) {
    notes.push({ key: 'frequency: ' + f.name, text: frequencyText(f.name, (f.rows ?? []).map((r: R) => ({ label: r.label, count: r.frequency }))) })
  }
  const matrix: R[] = results?.correlation?.matrix ?? []
  matrix.forEach((row, i) => {
    for (let j = i + 1; j < matrix.length; j++) {
      const c = row.cells[j]
      notes.push({ key: `correlation: ${row.name} and ${matrix[j].name}`, text: correlationText(row.name, matrix[j].name, { ...c, df: c?.n - 2 }) })
    }
  })
  for (const [name, write] of Object.entries(writers)) {
    if (results?.[name]) notes.push({ key: name, text: write(results[name]) })
    ;(results?.[name + '_runs'] ?? []).forEach((run: R, i: number) => notes.push({ key: `${name} run ${i + 1}`, text: write(run) }))
  }
  return notes
}
