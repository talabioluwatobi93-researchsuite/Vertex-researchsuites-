import { requireSessionAccess } from '@/lib/sessionAuth'
import { getLockInfo } from '@/lib/vaultLock'
import { NextRequest, NextResponse } from 'next/server'

export const maxDuration = 60
import { createClient } from '@supabase/supabase-js'
import { moderationAnalysis } from "@/lib/stats"
import { partialCorrelation, binaryCorrelation, itemAnalysis } from "@/lib/correlationExtras"
import { mean, sd, skewness, pearson, spearman, olsRegression, independentTTest, oneWayAnova, chiSquareTest, moderatedRegression, pairedTTest, mannWhitneyU, wilcoxonSignedRank, kruskalWallis, twoWayAnova, sobelMediation, logisticRegression } from '@/lib/stats'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
)

function r3(n: number): number { return Math.round(n * 1000) / 1000 }
function r2(n: number): number { return Math.round(n * 100) / 100 }
function r1(n: number): number { return Math.round(n * 10) / 10 }

// PHASE6: text mappings are saved under the parent construct id; item ids fall back to it
function lookupTextMapping(textMappings: Record<string, any>, id: string): any {
  if (!textMappings || !id) return undefined
  if (textMappings[id]) return textMappings[id]
  if (id.startsWith('item::')) {
    const m = id.slice(6).match(/^(.*?)(?:::|:)(\d+)$/)
    if (m) return textMappings[m[1]]
  }
  return undefined
}

    function resolveNumeric(raw: any, constructId: string, textMappings: Record<string, any>): number | null {
      if (raw === null || raw === undefined || String(raw).trim() === '') return null
      const str = String(raw).trim()
      const direct = Number(str)
      if (!isNaN(direct)) return direct
      const mapping = lookupTextMapping(textMappings, constructId)
      if (mapping && mapping[str] !== undefined) return Number(mapping[str])
      return null
    }

    export function getConstructScore(row: any[], construct: any, textMappings: Record<string, any>): number | null {
      const cols: number[] = construct.columnIndexes || []
      const reverseIdx: number[] = construct.reverseIndexes || []
      const scaleMin = construct.scaleMin ?? 1
      const scaleMax = construct.scaleMax ?? 5
      const scaleReversed = !!construct.scaleReversed

      const values: number[] = []
      for (const ci of cols) {
        let num = resolveNumeric(row[ci], construct.id, textMappings)
        if (num === null) continue
        if (scaleReversed) num = (scaleMin + scaleMax) - num
        const scored = reverseIdx.includes(ci) ? (scaleMin + scaleMax) - num : num
        values.push(scored)
      }
      if (values.length === 0) return null
      return mean(values)
    }

export async function POST(req: NextRequest) {
  try {
    const { sessionId } = await req.json()
    const own1 = await requireSessionAccess(req, sessionId, 'quantitative_analysis_sessions')
    if (!own1.ok) return NextResponse.json({ error: own1.error }, { status: own1.status })
    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 })
    }

    const { data: session, error } = await supabase
      .from('quantitative_analysis_sessions')
      .select('*')
      .eq('id', sessionId)
      .single()

    if (error || !session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const rawData: any[][] = session.raw_data || []
    const constructs: any[] = session.constructs || []
    const columnHeaders: string[] = session.column_headers || []
    const cleaningConfig: any = session.cleaning_config || {}
    const analysisTypes: string[] = session.analysis_type || []
    const missingConfig = cleaningConfig.missing_values || {}
    const duplicateInfo = cleaningConfig.duplicates || { row_indexes: [], action: 'excluded' }
    const textMappings = cleaningConfig.text_mappings || {}
    const demographicMappings = cleaningConfig.demographic_mappings || {}
    const qText = (col: any): string => String((session as any).questionnaire_mapping?.[columnHeaders[col]]?.questionText || '').trim() || String(columnHeaders[col] ?? '').replace(/^Q\d+_/, '')
    const vxSeen: Record<string, Record<string, string>> = {}
    const vxName = (col: any, v: any): string => { const k = String(v ?? '').trim(); return vxSeen[String(col)]?.[k] ?? (demographicMappings as any)[col]?.[k] ?? k }
    const straightLining = cleaningConfig.straight_lining || { detected_row_indexes: [], action: 'excluded' }

    const excludedRowIndexes = new Set<number>()
    if (duplicateInfo.action === 'excluded') {
      (duplicateInfo.row_indexes || []).forEach((idx: number) => excludedRowIndexes.add(idx))
    }
    if (straightLining.action === 'excluded') {
      (straightLining.detected_row_indexes || []).forEach((idx: number) => excludedRowIndexes.add(idx))
    }

    const rowIsMissingForExcludeRow = (row: any[]): boolean => {
      for (const c of constructs) {
        const cfg = missingConfig[c.id]
        if (!cfg || cfg.strategy !== 'exclude_row') continue
        const cols: number[] = c.columnIndexes || []
        const hasMissing = cols.some((ci) => {
          const val = row[ci]
          return val === null || val === undefined || String(val).trim() === ''
        })
        if (hasMissing) return true
      }
      return false
    }

    const cleanedRows: any[][] = []
    rawData.forEach((row, idx) => {
      if (excludedRowIndexes.has(idx)) return
      if (rowIsMissingForExcludeRow(row)) return
      cleanedRows.push(row)
    })

    // resolve a raw cell to a number, applying the construct's text-to-value mapping first if needed


    const ivConstructs = constructs.filter((c) => c.role === 'IV')
    const dvConstructs = constructs.filter((c) => c.role === 'DV')
    const demoConstructs = constructs.filter((c) => c.role === 'Demographic')
    const pickScaleConstructs = constructs.filter((c: any) => c.role === 'IV' || c.role === 'DV')
  const corrPickIds: string[] = Array.isArray(session.correlation_config?.corrVarIds) ? session.correlation_config.corrVarIds.map(String) : []
  const scaleConstructsList = corrPickIds.length >= 2 ? pickScaleConstructs.filter((c: any) => corrPickIds.includes(String(c.id))) : pickScaleConstructs
    const allScaleConstructs = constructs.filter((c) => c.role !== 'Demographic')

    const constructScores: Record<string, number[]> = {}
    allScaleConstructs.forEach((c) => { constructScores[c.id] = [] })

    cleanedRows.forEach((row) => {
      allScaleConstructs.forEach((c) => {
        const score = getConstructScore(row, c, textMappings)
        if (score !== null) constructScores[c.id].push(score)
      })
    })

    const constructScoresByRow: Record<string, (number | null)[]> = {}
    allScaleConstructs.forEach((c) => {
      constructScoresByRow[c.id] = cleanedRows.map((row: any) => getConstructScore(row, c, textMappings))
    })

    const descriptives = allScaleConstructs.map((c) => {
      const scores = constructScores[c.id]
      return {
        name: c.name,
        role: c.role,
        n: scores.length,
        mean: r2(mean(scores)),
        sd: r2(sd(scores)),
        min: r2(Math.min(...scores)),
        max: r2(Math.max(...scores))
      }
    })

    const frequencyTables = demoConstructs.flatMap((c) => {
      const mapping = textMappings[c.id]
      const reverseMap: Record<string, string> = {}
      if (mapping) {
        Object.entries(mapping).forEach(([text, num]) => {
          reverseMap[String(num)] = text
        })
      }
      const cols: number[] = c.columnIndexes || []
      return cols.map((col) => {
        const tableLabel = qText(col) || c.name
        const counts: Record<string, number> = {}
        let validTotal = 0
        let missingCount = 0

        cleanedRows.forEach((row) => {
          const val = row[col]
          if (val === null || val === undefined || String(val).trim() === '') {
            missingCount++
            return
          }
          const key = String(val).trim()
          counts[key] = (counts[key] || 0) + 1
          validTotal++
        })

        const allTotal = validTotal + missingCount
        let cumulative = 0
        const merged = new Map<string, { label: string; count: number }>()
        Object.entries(counts).forEach(([rawLabel, count]) => {
          const label = String((demographicMappings[col] || demographicMappings[String(col)] || {})[rawLabel] || reverseMap[rawLabel] || rawLabel).trim().replace(/\s+/g, ' ')
          ;(vxSeen[String(col)] ||= {})[String(rawLabel).trim()] = label
          const hit = merged.get(label.toLowerCase())
          if (hit) hit.count += count
          else merged.set(label.toLowerCase(), { label, count })
        })
        const rows = Array.from(merged.values()).map(({ label, count }) => {
          const validPercent = validTotal > 0 ? (count / validTotal) * 100 : 0
          cumulative += validPercent
          return {
            label,
            frequency: count,
            percent: r1(allTotal > 0 ? (count / allTotal) * 100 : 0),
            validPercent: r1(validPercent),
            cumulativePercent: r1(cumulative)
          }
        })

        return { name: tableLabel, nValid: validTotal, nMissing: missingCount, rows }
      })
    })

    let correlation: any = null
    if (analysisTypes.includes('correlation') && scaleConstructsList.length >= 2) {
      const includeSpearman = session.correlation_config?.includeSpearman === true
      const matrix: any[] = []
      const spearmanMatrix: any[] | null = includeSpearman ? [] : null
      for (const rowC of scaleConstructsList) {
        const rowResult: any = { name: rowC.name, cells: [] }
        const spearmanRowResult: any = includeSpearman ? { name: rowC.name, cells: [] } : null
        for (const colC of scaleConstructsList) {
          if (rowC.id === colC.id) {
            rowResult.cells.push({ r: 1, p: null, pOneTailed: null, n: constructScores[rowC.id].length })
            if (includeSpearman) {
              spearmanRowResult.cells.push({ r: 1, p: null, pOneTailed: null, n: constructScores[rowC.id].length })
            }
            continue
          }
          // pairwise: only respondents who answered both (SPSS default for correlation)
          const rowA = constructScoresByRow[rowC.id]
          const rowB = constructScoresByRow[colC.id]
          const pairIdx: number[] = []
          for (let k = 0; k < rowA.length; k++) { if (rowA[k] !== null && rowB[k] !== null) pairIdx.push(k) }
          const x = pairIdx.map((k) => rowA[k] as number)
          const y = pairIdx.map((k) => rowB[k] as number)
          const n = x.length
          const result = pearson(x, y)
          rowResult.cells.push({ r: r3(result.r), p: r3(result.p), pOneTailed: r3(result.pOneTailed), n: result.n })
          if (includeSpearman) {
            const spearmanResult = spearman(x, y)
            spearmanRowResult.cells.push({ r: r3(spearmanResult.r), p: r3(spearmanResult.p), pOneTailed: r3(spearmanResult.pOneTailed), n: spearmanResult.n })
          }
        }
        matrix.push(rowResult)
        if (spearmanMatrix) {
          spearmanMatrix.push(spearmanRowResult)
        }
      }
      // Flag constructs with notably skewed distributions (|skew| > 1 is a common rule of
      // thumb for "substantial" skew) - used to recommend Spearman as more appropriate
      // for that construct's correlations, without hiding either result.
      const skewFlags: Record<string, boolean> = {}
      scaleConstructsList.forEach((c) => {
        const skew = constructScores[c.id].length >= 3 ? skewness(constructScores[c.id]) : 0
        skewFlags[c.id] = Math.abs(skew) > 1
      })
      const anySkewed = scaleConstructsList.some((c) => skewFlags[c.id])
      const recommendation = anySkewed
        ? (includeSpearman
            ? 'Some variables show notable skew - Spearman may be more robust for those correlations. Both are reported below.'
            : "Some variables show notable skew - consider also requesting Spearman's rank correlation for more robust results.")
        : 'Data distributions appear reasonably normal - Pearson (the default correlation) is appropriate here.'

      // PHASE8B: partial correlation (only when ticked), respondents matched
      let partialOut: any = null
      const partialIds: string[] = session.correlation_config && Array.isArray(session.correlation_config.partialControlIds) ? session.correlation_config.partialControlIds.map(String) : []
      const partialCtl: any[] = session.correlation_config && session.correlation_config.partialOn === true ? Array.from(new Set(partialIds)).map((id) => allScaleConstructs.find((c: any) => String(c.id) === id)).filter(Boolean) : []
      if (partialCtl.length > 0) {
        const ctlIds = partialCtl.map((c: any) => String(c.id))
        const pMatrix: any[] = []
        for (const rowC of scaleConstructsList) {
          const cells: any[] = []
          for (const colC of scaleConstructsList) {
            const empty = { r: null, p: null, pOneTailed: null, n: 0, df: null }
            if (rowC.id === colC.id || ctlIds.includes(String(rowC.id)) || ctlIds.includes(String(colC.id))) { cells.push(empty); continue }
            const a = constructScoresByRow[rowC.id]
            const b = constructScoresByRow[colC.id]
            const idx: number[] = []
            for (let k = 0; k < a.length; k++) { if (a[k] !== null && b[k] !== null && partialCtl.every((c: any) => constructScoresByRow[c.id][k] !== null)) idx.push(k) }
            const res = partialCorrelation(idx.map((k) => a[k] as number), idx.map((k) => b[k] as number), partialCtl.map((c: any) => idx.map((k) => constructScoresByRow[c.id][k] as number)))
            cells.push(res ? { r: r3(res.r), p: r3(res.p), pOneTailed: r3(res.pOneTailed), n: res.n, df: res.df } : { ...empty, n: idx.length })
          }
          pMatrix.push({ name: rowC.name, cells })
        }
        partialOut = { labels: scaleConstructsList.map((c: any) => c.name), controls: partialCtl.map((c: any) => c.name), matrix: pMatrix }
      }
      // PHASE8C: point-biserial / phi (only when ticked), respondents matched
      let binaryOut: any = null
      const binariesOut: any[] = []
      const binIds: string[] = Array.from(new Set<string>(session.correlation_config && session.correlation_config.binaryOn === true ? (Array.isArray(session.correlation_config.binaryVarIds) && session.correlation_config.binaryVarIds.length > 0 ? session.correlation_config.binaryVarIds.map(String) : (session.correlation_config.binaryVarId ? [String(session.correlation_config.binaryVarId)] : [])) : []))
      for (const binId of binIds) { if (!binId) continue
        const binC: any = resolveVariableConstruct(binId, constructs, columnHeaders)
        const binCol: number = binC && binC.columnIndexes && binC.columnIndexes.length === 1 ? binC.columnIndexes[0] : -1
        const binLabels: string[] = binCol >= 0 ? cleanedRows.map((row: any) => String(row[binCol] === null || row[binCol] === undefined ? '' : row[binCol]).trim()) : []
        const binUniq: string[] = Array.from(new Set(binLabels.filter(Boolean)))
        if (binUniq.length === 2) {
          const binRows: any[] = []
          for (const c of scaleConstructsList) {
            const empty = { name: c.name, r: null, p: null, pOneTailed: null, n: 0, df: null }
            if (String(c.id) === binId) { binRows.push(empty); continue }
            const sc = constructScoresByRow[c.id]
            const gI: number[] = []
            const yI: number[] = []
            for (let k = 0; k < sc.length; k++) { if (binLabels[k] && sc[k] !== null) { gI.push(binLabels[k] === binUniq[1] ? 1 : 0); yI.push(sc[k] as number) } }
            const bres = binaryCorrelation(gI, yI)
            binRows.push(bres ? { name: c.name, r: r3(bres.r), p: r3(bres.p), pOneTailed: r3(bres.pOneTailed), n: bres.n, df: bres.df } : { ...empty, n: gI.length })
          }
          const oneBin: any = { name: binC.name, label0: binUniq[0], label1: binUniq[1], rows: binRows }
          binariesOut.push(oneBin)
          if (!binaryOut) binaryOut = oneBin
        }
      }
      // PHASE8D: item-level and item-total correlation (only when ticked), respondents matched
      let itemsOut: any = null
      const itemsListOut: any[] = []
      const itemIds: string[] = Array.from(new Set<string>(session.correlation_config && session.correlation_config.itemOn === true ? (Array.isArray(session.correlation_config.itemVarIds) && session.correlation_config.itemVarIds.length > 0 ? session.correlation_config.itemVarIds.map(String) : (session.correlation_config.itemVarId ? [String(session.correlation_config.itemVarId)] : [])) : []))
      for (const itemId of itemIds) { if (!itemId) continue
        const itC: any = allScaleConstructs.find((c: any) => String(c.id) === itemId)
        const itCols: number[] = itC && Array.isArray(itC.columnIndexes) ? itC.columnIndexes : []
        if (itC && itCols.length >= 2) {
          const itMin: number = itC.scaleMin ?? 1
          const itMax: number = itC.scaleMax ?? 5
          const itRev: number[] = itC.reverseIndexes || []
          const itRows: number[][] = []
          cleanedRows.forEach((row: any) => {
            const vals: number[] = []
            for (const ci of itCols) {
              let num = resolveNumeric(row[ci], itC.id, textMappings)
              if (num === null) return
              if (itC.scaleReversed) num = (itMin + itMax) - num
              vals.push(itRev.includes(ci) ? (itMin + itMax) - num : num)
            }
            itRows.push(vals)
          })
          const ia = itemAnalysis(itCols.map((_: number, j: number) => itRows.map((r) => r[j])))
          if (ia) {
            const fx = (cell: any) => ({ r: cell.r === null ? null : r3(cell.r), p: cell.p === null ? null : r3(cell.p) })
            const oneItems: any = { construct: itC.name, labels: itCols.map((ci: number) => qText(ci) || ('Item ' + ci)), n: ia.n, df: ia.df, matrix: ia.matrix.map((row: any[]) => row.map(fx)), itemTotal: ia.itemTotal.map(fx) }
            itemsListOut.push(oneItems)
            if (!itemsOut) itemsOut = oneItems
          }
        }
      }
      correlation = { labels: scaleConstructsList.map((c) => c.name), matrix, spearmanMatrix, skewFlags, recommendation, partial: partialOut || undefined, binary: binaryOut || undefined, binaries: binariesOut.length > 0 ? binariesOut : undefined, items: itemsOut || undefined, itemsList: itemsListOut.length > 0 ? itemsListOut : undefined }
    }

    const regIvIds: string[] = Array.isArray(session.correlation_config?.regIvIds) ? session.correlation_config.regIvIds.map(String) : []
  const regDvId: string = typeof session.correlation_config?.regDvId === 'string' ? session.correlation_config.regDvId : ''
  const regPicked = regIvIds.length >= 1 && regDvId !== ''
  const regIvs = regPicked ? pickScaleConstructs.filter((c: any) => regIvIds.includes(String(c.id)) && String(c.id) !== regDvId) : ivConstructs
  const regDvs = regPicked ? pickScaleConstructs.filter((c: any) => String(c.id) === regDvId) : dvConstructs
  let regression: any = null
    if (analysisTypes.includes('regression') && regIvs.length >= 1 && regDvs.length >= 1) {
      const dv = regDvs[0]
      // listwise: only respondents who answered the DV and every IV (SPSS default for regression)
      const dvRow = dv ? constructScoresByRow[dv.id] : []
      const rowsOk: number[] = []
      for (let k = 0; k < dvRow.length; k++) { if (dvRow[k] !== null && regIvs.every((c) => constructScoresByRow[c.id][k] !== null)) rowsOk.push(k) }
      const n = rowsOk.length

      if (n >= regIvs.length + 2) {
        const y = rowsOk.map((k) => dvRow[k] as number)
        const X = rowsOk.map((k) => [
          1,
          ...regIvs.map((c) => constructScoresByRow[c.id][k] as number)
        ])
        const ivNames = regIvs.map((c) => c.name)
        const reg = olsRegression(y, X, ivNames)

        regression = {
          dvName: dv.name,
          ivNames,
          variablesEntered: { entered: ivNames, removed: [], method: 'Enter' },
          pickedNotUsed: regPicked ? Array.from(new Set([...regIvIds, regDvId])).filter((id) => !regIvs.some((c: any) => String(c.id) === id) && String(dv.id) !== id).map((id) => String((constructs.find((c: any) => String(c.id) === id) || {}).name || 'Unknown variable')) : [],
          modelSummary: {
            r: r3(reg.multipleR),
            rSquared: r3(reg.rSquared),
            adjRSquared: r3(reg.adjRSquared),
            stdError: r3(reg.stdErrEstimate),
            rSquaredChange: r3(reg.rSquared),
            fChange: r3(reg.F),
            df1: reg.dfRegression,
            df2: reg.dfResidual,
            sigFChange: r3(reg.fP)
          },
          anova: {
            regression: { ss: r3(reg.ssRegression), df: reg.dfRegression, ms: r3(reg.msRegression) },
            residual: { ss: r3(reg.ssResidual), df: reg.dfResidual, ms: r3(reg.msResidual) },
            total: { ss: r3(reg.ssTotal), df: reg.dfRegression + reg.dfResidual },
            F: r3(reg.F),
            p: r3(reg.fP)
          },
          coefficients: [
            { name: '(Constant)', B: r3(reg.coefficients[0]), SE: r3(reg.standardErrors[0]), beta: null, t: r3(reg.tStats[0]), p: r3(reg.pValues[0]) },
            ...ivNames.map((name, i) => ({
              name,
              B: r3(reg.coefficients[i + 1]),
              SE: r3(reg.standardErrors[i + 1]),
              beta: r3(reg.betas[i]),
              t: r3(reg.tStats[i + 1]),
            vif: (reg.vif && reg.vif[i] != null) ? r3(reg.vif[i]) : null,
            tolerance: (reg.tolerance && reg.tolerance[i] != null) ? r3(reg.tolerance[i]) : null,
              p: r3(reg.pValues[i + 1])
            }))
          ]
        }
      }
    }


    let logistic: any = null
    if (analysisTypes.includes('logistic') && ivConstructs.length >= 1 && dvConstructs.length >= 1) {
      const dv = dvConstructs[0]
      const dvScores: number[] | undefined = constructScores[dv.id]
      const n = dvScores ? Math.min(dvScores.length, ...ivConstructs.map((c: any) => constructScores[c.id].length)) : 0

      if (n >= ivConstructs.length + 2 && dvScores) {
        const yFull = dvScores.slice(0, n)
        const isBinary = yFull.every((v: number) => v === 0 || v === 1)
        const uniqueVals = new Set(yFull)

        if (isBinary && uniqueVals.size === 2) {
          const X = Array.from({ length: n }, (_, i) => [
            ...ivConstructs.map((c: any) => constructScores[c.id][i])
          ])
          const ivNames = ivConstructs.map((c: any) => c.name)
          const logResult = logisticRegression(yFull, X, ivNames)
          logistic = {
            dvName: dv.name,
            ivNames,
            ...logResult
          }
        }
      }
    }

    const extraRunErrors: { type: string; reason: string }[] = [] // PHASE7G
    let ttest: any = null
    if (analysisTypes.includes('ttest') && session.ttest_config) {
      const { groupConstructId, outcomeConstructId } = session.ttest_config
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const group1Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[0]
        const group2Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[1]

        const group1Scores: number[] = []
        const group2Scores: number[] = []

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (label === group1Label) group1Scores.push(score)
          else if (label === group2Label) group2Scores.push(score)
        })

        if (group1Scores.length >= 2 && group2Scores.length >= 2) {
          const ttestResult = independentTTest(group1Scores, group2Scores)
          ttest = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            group1Label, group2Label,
            ...ttestResult,
          }
        }
      }
    }

    // PHASE7G: extra runs (Run 2, Run 3) of ttest, calculated with exactly the same logic as run 1
    const ttest_runs: any[] = []
    if (analysisTypes.includes('ttest') && session.ttest_config && Array.isArray(session.ttest_config.extraRuns)) {
      session.ttest_config.extraRuns.slice(0, 2).forEach((cfgRun: any, ri: number) => {
        let ttest: any = null
        if (analysisTypes.includes('ttest') && cfgRun) {
      const { groupConstructId, outcomeConstructId } = cfgRun
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const group1Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[0]
        const group2Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[1]

        const group1Scores: number[] = []
        const group2Scores: number[] = []

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (label === group1Label) group1Scores.push(score)
          else if (label === group2Label) group2Scores.push(score)
        })

        if (group1Scores.length >= 2 && group2Scores.length >= 2) {
          const ttestResult = independentTTest(group1Scores, group2Scores)
          ttest = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            group1Label, group2Label,
            ...ttestResult,
          }
        }
      }
    }
        if (ttest) ttest_runs.push({ run: ri + 2, ...JSON.parse(JSON.stringify(ttest)) })
        else extraRunErrors.push({ type: 'ttest (Run ' + (ri + 2) + ')', reason: 'This run could not be produced: a chosen variable was not found, or a group has fewer than 2 valid answers.' })
      })
    }
    // PHASE8A: extra regression runs (Run 2 to Run 5), same method as run 1, respondents matched (listwise)
    const regression_runs: any[] = []
    const regExtra: any[] = session.correlation_config && Array.isArray(session.correlation_config.regRunsMore) ? session.correlation_config.regRunsMore.slice(0, 4) : []
    if (analysisTypes.includes('regression') && regExtra.length > 0) {
      regExtra.forEach((cfgRun: any, ri: number) => {
        const label = 'regression (Run ' + (ri + 2) + ')'
        try {
          const dvX: any = pickScaleConstructs.find((c: any) => String(c.id) === String(cfgRun && cfgRun.dvId))
          const ivIdsX: string[] = Array.isArray(cfgRun && cfgRun.ivIds) ? cfgRun.ivIds.map(String) : []
          const ivsX: any[] = Array.from(new Set(ivIdsX)).filter((id) => !dvX || id !== String(dvX.id)).map((id) => pickScaleConstructs.find((c: any) => String(c.id) === id)).filter(Boolean)
          if (!dvX || ivsX.length < 1) { extraRunErrors.push({ type: label, reason: 'This run needs one dependent variable and at least one independent variable.' }); return }
          const dvRowX: (number | null)[] = constructScoresByRow[dvX.id] || []
          const okX: number[] = []
          for (let k = 0; k < dvRowX.length; k++) { if (dvRowX[k] !== null && ivsX.every((c: any) => constructScoresByRow[c.id][k] !== null)) okX.push(k) }
          if (okX.length < ivsX.length + 2) { extraRunErrors.push({ type: label, reason: 'Not enough respondents answered every variable in this run.' }); return }
          const namesX = ivsX.map((c: any) => c.name)
          const regX = olsRegression(okX.map((k) => dvRowX[k] as number), okX.map((k) => [1, ...ivsX.map((c: any) => constructScoresByRow[c.id][k] as number)]), namesX)
          regression_runs.push({
            run: ri + 2, dvName: dvX.name, ivNames: namesX,
            variablesEntered: { entered: namesX, removed: [], method: 'Enter' },
            modelSummary: { r: r3(regX.multipleR), rSquared: r3(regX.rSquared), adjRSquared: r3(regX.adjRSquared), stdError: r3(regX.stdErrEstimate), rSquaredChange: r3(regX.rSquared), fChange: r3(regX.F), df1: regX.dfRegression, df2: regX.dfResidual, sigFChange: r3(regX.fP) },
            anova: { regression: { ss: r3(regX.ssRegression), df: regX.dfRegression, ms: r3(regX.msRegression) }, residual: { ss: r3(regX.ssResidual), df: regX.dfResidual, ms: r3(regX.msResidual) }, total: { ss: r3(regX.ssTotal), df: regX.dfRegression + regX.dfResidual }, F: r3(regX.F), p: r3(regX.fP) },
            coefficients: [
              { name: '(Constant)', B: r3(regX.coefficients[0]), SE: r3(regX.standardErrors[0]), beta: null, t: r3(regX.tStats[0]), p: r3(regX.pValues[0]) },
              ...namesX.map((name: string, i: number) => ({ name, B: r3(regX.coefficients[i + 1]), SE: r3(regX.standardErrors[i + 1]), beta: r3(regX.betas[i]), t: r3(regX.tStats[i + 1]), vif: (regX.vif && regX.vif[i] != null) ? r3(regX.vif[i]) : null, tolerance: (regX.tolerance && regX.tolerance[i] != null) ? r3(regX.tolerance[i]) : null, p: r3(regX.pValues[i + 1]) }))
            ]
          })
        } catch (e) {
          extraRunErrors.push({ type: label, reason: 'This run could not be calculated. Check that its variables are not almost identical to each other.' })
        }
      })
    }

    let moderation: any = null
    if (analysisTypes.includes('moderation') && session.moderation_config) {
      const { predictorConstructId, moderatorConstructId, outcomeConstructId } = session.moderation_config
      const predictorScores = constructScores[predictorConstructId]
      const moderatorScores = constructScores[moderatorConstructId]
      const outcomeScores = constructScores[outcomeConstructId]
      if (predictorScores && moderatorScores && outcomeScores) {
        const n = Math.min(predictorScores.length, moderatorScores.length, outcomeScores.length)
        if (n >= 4) {
          const y = outcomeScores.slice(0, n)
          const predictor = predictorScores.slice(0, n)
          const moderatorArr = moderatorScores.slice(0, n)
          const modResult = moderatedRegression(y, predictor, moderatorArr)
          const predictorName = (constructs.find((c: any) => c.id === predictorConstructId) || {}).name || 'Predictor'
          const moderatorName = (constructs.find((c: any) => c.id === moderatorConstructId) || {}).name || 'Moderator'
          const outcomeName = (constructs.find((c: any) => c.id === outcomeConstructId) || {}).name || 'Outcome'
          const reg = modResult.ss
          moderation = {
            predictorName,
            moderatorName,
            outcomeName,
            modelSummary: {
              r: r3(reg.multipleR),
              rSquared: r3(reg.rSquared),
              adjRSquared: r3(reg.adjRSquared),
              stdError: r3(reg.stdErrEstimate)
            },
            anova: {
              regression: { ss: r3(reg.ssRegression), df: reg.dfRegression, ms: r3(reg.msRegression) },
              residual: { ss: r3(reg.ssResidual), df: reg.dfResidual, ms: r3(reg.msResidual) },
              total: { ss: r3(reg.ssTotal), df: reg.dfRegression + reg.dfResidual }
            },
            F: r3(reg.F),
            p: r3(reg.pF),
            coefficients: [
              { name: '(Constant)', B: r3(reg.coefficients[0]), SE: r3(reg.standardErrors[0]), beta: null, t: r3(reg.tStats[0]), p: r3(reg.pValues[0]) },
              { name: predictorName, B: r3(reg.coefficients[1]), SE: r3(reg.standardErrors[1]), beta: r3(reg.betas[0]), t: r3(reg.tStats[1]), p: r3(reg.pValues[1]) },
              { name: moderatorName, B: r3(reg.coefficients[2]), SE: r3(reg.standardErrors[2]), beta: r3(reg.betas[1]), t: r3(reg.tStats[2]), p: r3(reg.pValues[2]) },
              { name: `${predictorName} x ${moderatorName} (Interaction)`, B: r3(reg.coefficients[3]), SE: r3(reg.standardErrors[3]), beta: r3(reg.betas[2]), t: r3(reg.tStats[3]), p: r3(reg.pValues[3]) }
            ]
          }
        }
      }
    }
    // PHASE7B: moderation via moderationAnalysis (complete cases per respondent; scale, 2-group and multi-group moderators)
    let moderationError: string | null = null
    if (analysisTypes.includes('moderation') && session.moderation_config) {
      try {
        const modCfg: any = session.moderation_config
        const xC: any = resolveVariableConstruct(modCfg.predictorConstructId, constructs, columnHeaders)
        const wC: any = resolveVariableConstruct(modCfg.moderatorConstructId, constructs, columnHeaders)
        const yC: any = resolveVariableConstruct(modCfg.outcomeConstructId, constructs, columnHeaders)
        if (!xC || !wC || !yC) {
          const lost = [!xC ? 'predictor' : '', !wC ? 'moderator' : '', !yC ? 'outcome' : ''].filter(Boolean)
          moderationError = 'A chosen variable was not found: ' + lost.join(', ') + '.'
        } else {
          const wIsDemo = wC.role === 'Demographic'
          const useNumeric = !wIsDemo || modCfg.moderatorCoding === 'numeric'
          const wCol: any = wC.columnIndexes ? wC.columnIndexes[0] : undefined
          const modRows = cleanedRows.map((row: any[]) => {
            const xs = getConstructScore(row, xC, textMappings)
            const ys = getConstructScore(row, yC, textMappings)
            let w: number | string
            if (useNumeric) {
              const ws = getConstructScore(row, wC, textMappings)
              w = ws === null ? NaN : ws
            } else {
              w = String(row[wCol] ?? '').trim()
            }
            return { x: xs === null ? NaN : xs, y: ys === null ? NaN : ys, w }
          })
          const labelOf = (raw: string): string => {
            const m: any = (demographicMappings as any)[wCol] || (demographicMappings as any)[String(wCol)] || {}
            return m[raw] || raw
          }
          const modRes = moderationAnalysis(modRows, {
            coding: useNumeric ? 'numeric' : 'categorical',
            names: { x: xC.name, w: wC.name, y: yC.name },
            labelOf,
          })
          if (modRes && modRes.error) moderationError = modRes.error
          else if (modRes) moderation = JSON.parse(JSON.stringify(modRes), (_k: string, v: any) => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v)) // PHASE7D: 4 decimals
        }
      } catch (e: any) {
        moderationError = 'The moderation could not be calculated: ' + (e && e.message ? e.message : 'unexpected error') + '.'
      }
    }

    // PHASE7E: optional extra moderation runs (Run 2 and Run 3), same calculation as run 1
    const moderationRuns: any[] = []
    const moderationRunErrors: { run: number; reason: string }[] = []
    if (analysisTypes.includes('moderation') && session.moderation_config && Array.isArray(session.moderation_config.extraRuns)) {
      session.moderation_config.extraRuns.slice(0, 2).forEach((cfg: any, ri: number) => {
        const runNo = ri + 2
        try {
          const xC: any = resolveVariableConstruct(cfg.predictorConstructId, constructs, columnHeaders)
          const wC: any = resolveVariableConstruct(cfg.moderatorConstructId, constructs, columnHeaders)
          const yC: any = resolveVariableConstruct(cfg.outcomeConstructId, constructs, columnHeaders)
          if (!xC || !wC || !yC) { moderationRunErrors.push({ run: runNo, reason: 'A chosen variable was not found.' }); return }
          const wIsDemo = wC.role === 'Demographic'
          const useNumeric = !wIsDemo || cfg.moderatorCoding === 'numeric'
          const wCol: any = wC.columnIndexes ? wC.columnIndexes[0] : undefined
          const runRows = cleanedRows.map((row: any[]) => {
            const xs = getConstructScore(row, xC, textMappings)
            const ys = getConstructScore(row, yC, textMappings)
            let w: number | string
            if (useNumeric) {
              const ws = getConstructScore(row, wC, textMappings)
              w = ws === null ? NaN : ws
            } else {
              w = String(row[wCol] ?? '').trim()
            }
            return { x: xs === null ? NaN : xs, y: ys === null ? NaN : ys, w }
          })
          const labelOf = (raw: string): string => {
            const m: any = (demographicMappings as any)[wCol] || (demographicMappings as any)[String(wCol)] || {}
            return m[raw] || raw
          }
          const rr: any = moderationAnalysis(runRows, { coding: useNumeric ? 'numeric' : 'categorical', names: { x: xC.name, w: wC.name, y: yC.name }, labelOf })
          if (rr && rr.error) { moderationRunErrors.push({ run: runNo, reason: rr.error }); return }
          if (rr) moderationRuns.push({ run: runNo, ...JSON.parse(JSON.stringify(rr), (_k: string, v: any) => (typeof v === 'number' ? Math.round(v * 10000) / 10000 : v)) })
        } catch (e: any) {
          moderationRunErrors.push({ run: runNo, reason: 'The moderation run could not be calculated: ' + (e && e.message ? e.message : 'unexpected error') + '.' })
        }
      })
    }

    let paired: any = null
    if (analysisTypes.includes('paired') && session.paired_config) {
      const { group1ConstructId, group2ConstructId, group1Label, group2Label } = session.paired_config
      const group1Scores = constructScores[group1ConstructId]
      const group2Scores = constructScores[group2ConstructId]
      if (group1Scores && group2Scores) {
        const n = Math.min(group1Scores.length, group2Scores.length)
        if (n >= 2) {
          const before = group1Scores.slice(0, n)
          const after = group2Scores.slice(0, n)
          const pairedResult = pairedTTest(before, after)
          const group1Name = group1Label || (resolveVariableConstruct(group1ConstructId, constructs, columnHeaders) || {}).name || 'Group 1'
          const group2Name = group2Label || (resolveVariableConstruct(group2ConstructId, constructs, columnHeaders) || {}).name || 'Group 2'
          paired = {
            group1Name,
            group2Name,
            ...pairedResult
          }
        }
      }
    }

    let mannwhitney: any = null
    if (analysisTypes.includes('mannwhitney') && session.mannwhitney_config) {
      const { groupConstructId, outcomeConstructId } = session.mannwhitney_config
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const group1Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[0]
        const group2Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[1]

        const group1Scores: number[] = []
        const group2Scores: number[] = []

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (label === group1Label) group1Scores.push(score)
          else if (label === group2Label) group2Scores.push(score)
        })

        if (group1Scores.length >= 2 && group2Scores.length >= 2) {
          const mwResult = mannWhitneyU(group1Scores, group2Scores)
          mannwhitney = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            group1Label,
            group2Label,
            ...mwResult
          }
        }
      }
    }

    // PHASE7G: extra runs (Run 2, Run 3) of mannwhitney, calculated with exactly the same logic as run 1
    const mannwhitney_runs: any[] = []
    if (analysisTypes.includes('mannwhitney') && session.mannwhitney_config && Array.isArray(session.mannwhitney_config.extraRuns)) {
      session.mannwhitney_config.extraRuns.slice(0, 2).forEach((cfgRun: any, ri: number) => {
        let mannwhitney: any = null
        if (analysisTypes.includes('mannwhitney') && cfgRun) {
      const { groupConstructId, outcomeConstructId } = cfgRun
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const group1Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[0]
        const group2Label = Array.from(new Set(cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)))[1]

        const group1Scores: number[] = []
        const group2Scores: number[] = []

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (label === group1Label) group1Scores.push(score)
          else if (label === group2Label) group2Scores.push(score)
        })

        if (group1Scores.length >= 2 && group2Scores.length >= 2) {
          const mwResult = mannWhitneyU(group1Scores, group2Scores)
          mannwhitney = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            group1Label,
            group2Label,
            ...mwResult
          }
        }
      }
    }
        if (mannwhitney) mannwhitney_runs.push({ run: ri + 2, ...JSON.parse(JSON.stringify(mannwhitney)) })
        else extraRunErrors.push({ type: 'mannwhitney (Run ' + (ri + 2) + ')', reason: 'This run could not be produced: a chosen variable was not found, or a group has fewer than 2 valid answers.' })
      })
    }

    let wilcoxon: any = null
    if (analysisTypes.includes('wilcoxon') && session.wilcoxon_config) {
      const { group1ConstructId, group2ConstructId, group1Label, group2Label } = session.wilcoxon_config
      const group1Scores = constructScores[group1ConstructId]
      const group2Scores = constructScores[group2ConstructId]
      if (group1Scores && group2Scores) {
        const n = Math.min(group1Scores.length, group2Scores.length)
        if (n >= 2) {
          const before = group1Scores.slice(0, n)
          const after = group2Scores.slice(0, n)
          const wilcoxonResult = wilcoxonSignedRank(before, after)
          const group1Name = group1Label || (resolveVariableConstruct(group1ConstructId, constructs, columnHeaders) || {}).name || 'Group 1'
          const group2Name = group2Label || (resolveVariableConstruct(group2ConstructId, constructs, columnHeaders) || {}).name || 'Group 2'
          wilcoxon = {
            group1Name,
            group2Name,
            ...wilcoxonResult
          }
        }
      }
    }

    let anova: any = null
    if (analysisTypes.includes('anova') && session.anova_config) {
      const { groupConstructId, outcomeConstructId } = session.anova_config
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const groupLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)
        )) as string[]

        const groupedScores: Record<string, number[]> = {}
        groupLabels.forEach((label) => { groupedScores[label] = [] })

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (groupedScores[label] !== undefined) groupedScores[label].push(score)
        })

        const validLabels = groupLabels.filter((label) => groupedScores[label].length >= 2)

        if (validLabels.length >= 3) {
          const groups = validLabels.map((label) => groupedScores[label])
          const a = oneWayAnova(groups)
          anova = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            groupLabels: validLabels,
            k: a.k,
            n: a.n,
            grandMean: r3(a.grandMean),
            ssBetween: r3(a.ssBetween),
            ssWithin: r3(a.ssWithin),
            ssTotal: r3(a.ssTotal),
            dfBetween: a.dfBetween,
            dfWithin: a.dfWithin,
            msBetween: r3(a.msBetween),
            msWithin: r3(a.msWithin),
            F: r3(a.f),
            p: r3(a.p),
            groupStats: a.groupStats.map((g, i) => ({
              label: validLabels[i],
              n: g.n,
              mean: r2(g.mean),
              sd: r2(g.sd),
              sem: r2(g.sem),
              ciLower: r2(g.ciLower),
              ciUpper: r2(g.ciUpper),
              min: r2(g.min),
              max: r2(g.max),
            })),
            tukey: a.tukey.map((t) => ({
              groupA: validLabels[t.i],
              groupB: validLabels[t.j],
              meanDiff: r3(t.meanDiff),
              seDiff: r3(t.seDiff),
              p: r3(t.p),
              ciLower: r3(t.ciLower),
              ciUpper: r3(t.ciUpper),
            })),
          }
        }
      }
    }

    // PHASE7G: extra runs (Run 2, Run 3) of anova, calculated with exactly the same logic as run 1
    const anova_runs: any[] = []
    if (analysisTypes.includes('anova') && session.anova_config && Array.isArray(session.anova_config.extraRuns)) {
      session.anova_config.extraRuns.slice(0, 2).forEach((cfgRun: any, ri: number) => {
        let anova: any = null
        if (analysisTypes.includes('anova') && cfgRun) {
      const { groupConstructId, outcomeConstructId } = cfgRun
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const groupLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol])).filter(Boolean)
        )) as string[]

        const groupedScores: Record<string, number[]> = {}
        groupLabels.forEach((label) => { groupedScores[label] = [] })

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (groupedScores[label] !== undefined) groupedScores[label].push(score)
        })

        const validLabels = groupLabels.filter((label) => groupedScores[label].length >= 2)

        if (validLabels.length >= 3) {
          const groups = validLabels.map((label) => groupedScores[label])
          const a = oneWayAnova(groups)
          anova = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            groupLabels: validLabels,
            k: a.k,
            n: a.n,
            grandMean: r3(a.grandMean),
            ssBetween: r3(a.ssBetween),
            ssWithin: r3(a.ssWithin),
            ssTotal: r3(a.ssTotal),
            dfBetween: a.dfBetween,
            dfWithin: a.dfWithin,
            msBetween: r3(a.msBetween),
            msWithin: r3(a.msWithin),
            F: r3(a.f),
            p: r3(a.p),
            groupStats: a.groupStats.map((g, i) => ({
              label: validLabels[i],
              n: g.n,
              mean: r2(g.mean),
              sd: r2(g.sd),
              sem: r2(g.sem),
              ciLower: r2(g.ciLower),
              ciUpper: r2(g.ciUpper),
              min: r2(g.min),
              max: r2(g.max),
            })),
            tukey: a.tukey.map((t) => ({
              groupA: validLabels[t.i],
              groupB: validLabels[t.j],
              meanDiff: r3(t.meanDiff),
              seDiff: r3(t.seDiff),
              p: r3(t.p),
              ciLower: r3(t.ciLower),
              ciUpper: r3(t.ciUpper),
            })),
          }
        }
      }
    }
        if (anova) anova_runs.push({ run: ri + 2, ...JSON.parse(JSON.stringify(anova)) })
        else extraRunErrors.push({ type: 'anova (Run ' + (ri + 2) + ')', reason: 'This run could not be produced: a chosen variable was not found, or a group has fewer than 2 valid answers.' })
      })
    }

    let kruskalwallis: any = null
    if (analysisTypes.includes('kruskalwallis') && session.kruskalwallis_config) {
      const { groupConstructId, outcomeConstructId } = session.kruskalwallis_config
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const groupLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol]))
        )).filter(Boolean) as string[]

        const groupedScores: Record<string, number[]> = {}
        groupLabels.forEach((label) => { groupedScores[label] = [] })

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (groupedScores[label] !== undefined) groupedScores[label].push(score)
        })

        const validLabels = groupLabels.filter((label) => groupedScores[label].length >= 2)

        if (validLabels.length >= 3) {
          const groups = validLabels.map((label) => groupedScores[label])
          const kwResult = kruskalWallis(groups)
          kruskalwallis = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            groupLabels: validLabels,
            ...kwResult
          }
        }
      }
    }

    // PHASE7G: extra runs (Run 2, Run 3) of kruskalwallis, calculated with exactly the same logic as run 1
    const kruskalwallis_runs: any[] = []
    if (analysisTypes.includes('kruskalwallis') && session.kruskalwallis_config && Array.isArray(session.kruskalwallis_config.extraRuns)) {
      session.kruskalwallis_config.extraRuns.slice(0, 2).forEach((cfgRun: any, ri: number) => {
        let kruskalwallis: any = null
        if (analysisTypes.includes('kruskalwallis') && cfgRun) {
      const { groupConstructId, outcomeConstructId } = cfgRun
      const groupConstruct = resolveVariableConstruct(groupConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (groupConstruct && outcomeConstruct) {
        const groupCol = groupConstruct.columnIndexes[0]
        const groupLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => vxName(groupCol, r[groupCol]))
        )).filter(Boolean) as string[]

        const groupedScores: Record<string, number[]> = {}
        groupLabels.forEach((label) => { groupedScores[label] = [] })

        cleanedRows.forEach((row: any[]) => {
          const label = vxName(groupCol, row[groupCol])
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (score === null) return
          if (groupedScores[label] !== undefined) groupedScores[label].push(score)
        })

        const validLabels = groupLabels.filter((label) => groupedScores[label].length >= 2)

        if (validLabels.length >= 3) {
          const groups = validLabels.map((label) => groupedScores[label])
          const kwResult = kruskalWallis(groups)
          kruskalwallis = {
            groupVariableName: groupConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            groupLabels: validLabels,
            ...kwResult
          }
        }
      }
    }
        if (kruskalwallis) kruskalwallis_runs.push({ run: ri + 2, ...JSON.parse(JSON.stringify(kruskalwallis)) })
        else extraRunErrors.push({ type: 'kruskalwallis (Run ' + (ri + 2) + ')', reason: 'This run could not be produced: a chosen variable was not found, or a group has fewer than 2 valid answers.' })
      })
    }

    let twowayanova: any = null
    if (analysisTypes.includes('twowayanova') && session.twowayanova_config) {
      const { factorAConstructId, factorBConstructId, outcomeConstructId } = session.twowayanova_config
      const factorAConstruct = resolveVariableConstruct(factorAConstructId, constructs, columnHeaders)
      const factorBConstruct = resolveVariableConstruct(factorBConstructId, constructs, columnHeaders)
      const outcomeConstruct = resolveVariableConstruct(outcomeConstructId, constructs, columnHeaders)

      if (factorAConstruct && factorBConstruct && outcomeConstruct) {
        const colA = factorAConstruct.columnIndexes[0]
        const colB = factorBConstruct.columnIndexes[0]

        const factorAValues: string[] = []
        const factorBValues: string[] = []
        const outcomeValues: number[] = []

        const mappingA = lookupTextMapping(textMappings, factorAConstruct.id)
        const reverseMapA: Record<string, string> = {}
        if (mappingA) Object.entries(mappingA).forEach(([text, num]: [string, any]) => { reverseMapA[String(num)] = text })

        const mappingB = lookupTextMapping(textMappings, factorBConstruct.id)
        const reverseMapB: Record<string, string> = {}
        if (mappingB) Object.entries(mappingB).forEach(([text, num]: [string, any]) => { reverseMapB[String(num)] = text })

        function resolveGroupLabel(raw: string, col: number, reverseMap: Record<string, string>): string {
          return (demographicMappings[col] || demographicMappings[String(col)] || {})[raw] || reverseMap[raw] || raw
        }

        cleanedRows.forEach((row: any[]) => {
          const rawLabelA = String(row[colA]).trim()
          const rawLabelB = String(row[colB]).trim()
          const labelA = resolveGroupLabel(rawLabelA, colA, reverseMapA)
          const labelB = resolveGroupLabel(rawLabelB, colB, reverseMapB)
          const score = getConstructScore(row, outcomeConstruct, textMappings)
          if (!rawLabelA || !rawLabelB || score === null) return
          factorAValues.push(labelA)
          factorBValues.push(labelB)
          outcomeValues.push(score)
        })

        const levelsACheck = Array.from(new Set(factorAValues))
        const levelsBCheck = Array.from(new Set(factorBValues))

        if (levelsACheck.length >= 2 && levelsBCheck.length >= 2 && outcomeValues.length >= (levelsACheck.length * levelsBCheck.length) + 1) {
          const twaResult = twoWayAnova(factorAValues, factorBValues, outcomeValues)
          twowayanova = {
            factorAName: factorAConstruct.name,
            factorBName: factorBConstruct.name,
            outcomeVariableName: outcomeConstruct.name,
            anovaTable: [
              { source: factorAConstruct.name, ss: r3(twaResult.factorA.ss), df: twaResult.factorA.df, ms: r3(twaResult.factorA.ms), F: r3(twaResult.factorA.f), p: r3(twaResult.factorA.p) },
              { source: factorBConstruct.name, ss: r3(twaResult.factorB.ss), df: twaResult.factorB.df, ms: r3(twaResult.factorB.ms), F: r3(twaResult.factorB.f), p: r3(twaResult.factorB.p) },
              { source: `${factorAConstruct.name} x ${factorBConstruct.name} (Interaction)`, ss: r3(twaResult.interaction.ss), df: twaResult.interaction.df, ms: r3(twaResult.interaction.ms), F: r3(twaResult.interaction.f), p: r3(twaResult.interaction.p) },
              { source: 'Error', ss: r3(twaResult.error.ss), df: twaResult.error.df, ms: r3(twaResult.error.ms), F: null, p: null },
              { source: 'Total', ss: r3(twaResult.total.ss), df: twaResult.total.df, ms: null, F: null, p: null }
            ],
            cellStats: twaResult.cellStats,
            marginalA: twaResult.marginalA,
            marginalB: twaResult.marginalB
          }
        }
      }
    }

    let mediation: any = null
    if (analysisTypes.includes('mediation') && session.mediation_config) {
      const { predictorConstructId, mediatorConstructId, outcomeConstructId } = session.mediation_config
      const predictorScores = constructScores[predictorConstructId]
      const mediatorScores = constructScores[mediatorConstructId]
      const outcomeScores = constructScores[outcomeConstructId]

      if (predictorScores && mediatorScores && outcomeScores) {
        const n = Math.min(predictorScores.length, mediatorScores.length, outcomeScores.length)
        if (n >= 4) {
          const predictor = predictorScores.slice(0, n)
          const mediatorArr = mediatorScores.slice(0, n)
          const outcomeArr = outcomeScores.slice(0, n)
          const medResult = sobelMediation(predictor, mediatorArr, outcomeArr)

          const predictorName = (constructs.find((c: any) => c.id === predictorConstructId) || {}).name || 'Predictor'
          const mediatorName = (constructs.find((c: any) => c.id === mediatorConstructId) || {}).name || 'Mediator'
          const outcomeName = (constructs.find((c: any) => c.id === outcomeConstructId) || {}).name || 'Outcome'

          mediation = {
            predictorName,
            mediatorName,
            outcomeName,
            ...medResult
          }
        }
      }
    }

    let chisquare: any = null
    if (analysisTypes.includes('chisquare') && session.chisquare_config) {
      const { rowConstructId, colConstructId } = session.chisquare_config
      const rowConstruct = resolveVariableConstruct(rowConstructId, constructs, columnHeaders)
      const colConstruct = resolveVariableConstruct(colConstructId, constructs, columnHeaders)

      if (rowConstruct && colConstruct) {
        const rowCol = rowConstruct.columnIndexes[0]
        const colCol = colConstruct.columnIndexes[0]

        const mappingRow = lookupTextMapping(textMappings, rowConstruct.id)
        const reverseMapRow: Record<string, string> = {}
        if (mappingRow) Object.entries(mappingRow).forEach(([text, num]: [string, any]) => { reverseMapRow[String(num)] = text })

        const mappingCol = lookupTextMapping(textMappings, colConstruct.id)
        const reverseMapCol: Record<string, string> = {}
        if (mappingCol) Object.entries(mappingCol).forEach(([text, num]: [string, any]) => { reverseMapCol[String(num)] = text })

        function resolveCatLabel(raw: string, col: number, reverseMap: Record<string, string>): string {
          return (demographicMappings[col] || demographicMappings[String(col)] || {})[raw] || reverseMap[raw] || raw
        }

        const rowLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => resolveCatLabel(String(r[rowCol]).trim(), rowCol, reverseMapRow)).filter(Boolean)
        )) as string[]
        const colLabels = Array.from(new Set(
          cleanedRows.map((r: any[]) => resolveCatLabel(String(r[colCol]).trim(), colCol, reverseMapCol)).filter(Boolean)
        )) as string[]

        const table: number[][] = rowLabels.map(() => colLabels.map(() => 0))
        const rowIndex: Record<string, number> = {}
        rowLabels.forEach((l, i) => { rowIndex[l] = i })
        const colIndex: Record<string, number> = {}
        colLabels.forEach((l, j) => { colIndex[l] = j })

        cleanedRows.forEach((row: any[]) => {
          const rLabel = resolveCatLabel(String(row[rowCol]).trim(), rowCol, reverseMapRow)
          const cLabel = resolveCatLabel(String(row[colCol]).trim(), colCol, reverseMapCol)
          if (!rLabel || !cLabel) return
          if (rowIndex[rLabel] === undefined || colIndex[cLabel] === undefined) return
          table[rowIndex[rLabel]][colIndex[cLabel]]++
        })

        if (rowLabels.length >= 2 && colLabels.length >= 2) {
          const cs = chiSquareTest(rowLabels, colLabels, table)
          chisquare = {
            rowVariableName: rowConstruct.name,
            colVariableName: colConstruct.name,
            rowLabels: cs.rowLabels,
            colLabels: cs.colLabels,
            colTotals: cs.colTotals,
            grandTotal: cs.grandTotal,
            crosstab: cs.crosstab,
            df: cs.df,
            pearsonChiSq: r3(cs.pearsonChiSq),
            pearsonP: r3(cs.pearsonP),
            likelihoodRatio: r3(cs.likelihoodRatio),
            likelihoodP: r3(cs.likelihoodP),
            linearByLinear: r3(cs.linearByLinear),
            linearP: r3(cs.linearP),
            cramersV: r3(cs.cramersV),
            minExpected: r2(cs.minExpected),
            cellsUnderFive: cs.cellsUnderFive,
            totalCells: cs.totalCells,
            pctCellsUnderFive: r2(cs.pctCellsUnderFive),
          }
        }
      }
    }

    // NEW: item-level descriptive table for each scale construct (IV/DV) - one row per
    // question ITEM (not the whole construct). Matches the fully-expanded Likert breakdown
    // format (per-point %, Mean, SD, Overall %). Fully dynamic - works for any scale range
    // and any number of items, nothing hardcoded.
    const itemDescriptives = allScaleConstructs.map((c) => {
      const cols: number[] = c.columnIndexes || []
      const reverseIdx: number[] = c.reverseIndexes || []
      const scaleMin = c.scaleMin ?? 1
      const scaleMax = c.scaleMax ?? 5

      const items = cols.map((col) => {
        const values: number[] = []
        const rawCounts: Record<number, number> = {}

        cleanedRows.forEach((row) => {
          let num = resolveNumeric(row[col], c.id, textMappings)
          if (num === null) return
          if (reverseIdx.includes(col)) num = (scaleMin + scaleMax) - num
          values.push(num)
          rawCounts[num] = (rawCounts[num] || 0) + 1
        })

        const n = values.length
        const pointPercents: Record<number, number> = {}
        for (let p = scaleMin; p <= scaleMax; p++) {
          pointPercents[p] = n > 0 ? r1(((rawCounts[p] || 0) / n) * 100) : 0
        }

        const m = n > 0 ? mean(values) : null
        const s = n > 0 ? sd(values) : null
        const overallPercent = m !== null ? r1((m / scaleMax) * 100) : null

        return {
          label: qText(col) || `Item ${col}`,
          n,
          pointPercents,
          mean: m !== null ? r2(m) : null,
          sd: s !== null ? r2(s) : null,
          overallPercent
        }
      })

      const compositeScores: number[] = []
        cleanedRows.forEach((row: any[]) => {
          const score = getConstructScore(row, c, textMappings)
          if (score !== null) compositeScores.push(score)
        })
        const totalMean = compositeScores.length > 0 ? r2(mean(compositeScores)) : null
        const totalSD = compositeScores.length > 0 ? r2(sd(compositeScores)) : null
        const totalOverallPercent = totalMean !== null ? r1((totalMean / scaleMax) * 100) : null

      return { constructName: c.name, scaleMin, scaleMax, items, totalMean, totalSD, totalOverallPercent }
    })

  // PHASE6B: never omit an analysis silently - say why it produced nothing
  const skippedAnalyses: { type: string; reason: string }[] = []
  {
    const produced: Record<string, any> = { correlation, regression, logistic, ttest, anova, chisquare, moderation, mannwhitney, paired, wilcoxon, kruskalwallis, twowayanova, mediation }
    const cfgKeys: Record<string, string> = { ttest: 'ttest_config', anova: 'anova_config', chisquare: 'chisquare_config', moderation: 'moderation_config', paired: 'paired_config', mannwhitney: 'mannwhitney_config', wilcoxon: 'wilcoxon_config', kruskalwallis: 'kruskalwallis_config', twowayanova: 'twowayanova_config', mediation: 'mediation_config' }
    for (const t of analysisTypes) {
      if (!(t in produced) || (produced[t] !== null && produced[t] !== undefined)) continue
      const ck = cfgKeys[t]
      const cfg: any = ck ? session[ck] : null
      let reason = 'Not enough valid data for this analysis, or the variable roles it needs were not set.'
      if (ck && !cfg) {
        reason = 'No variables were saved for this analysis. Choose the variables on the analysis screen and run again.'
      } else if (cfg) {
        const ids = Object.entries(cfg).filter(([k, v]) => /ConstructId$/.test(k) && v).map(([, v]) => String(v))
        const found = ids.map((i) => ({ i, c: resolveVariableConstruct(i, constructs, columnHeaders) }))
        const missing = found.filter((f) => !f.c).map((f) => f.i)
        const demo = found.filter((f) => f.c && f.c.role === 'Demographic').map((f) => f.c.name)
        if (missing.length) reason = 'A chosen variable was not found: ' + missing.join(', ') + '.'
        else if (t === 'mediation' && demo.length) reason = 'This analysis cannot yet use a demographic item (' + demo.join(', ') + '). Choose scale variables, or wait for the update that adds this.'
        else reason = 'The variables were found, but there were not enough valid answers (each group needs at least 2).'
      }
      skippedAnalyses.push({ type: t, reason: (t === 'moderation' && moderationError) ? moderationError : reason })
    }
    moderationRunErrors.forEach((e) => skippedAnalyses.push({ type: 'moderation (Run ' + e.run + ')', reason: e.reason }))
      extraRunErrors.forEach((e) => skippedAnalyses.push(e))
      if (skippedAnalyses.length) console.log('[calculate] skipped analyses:', JSON.stringify(skippedAnalyses))
  }

    const results = {
      sampleSize: cleanedRows.length,
      excludedRows: rawData.length - cleanedRows.length,
      descriptives: analysisTypes.includes('descriptive') ? descriptives : undefined,
      frequencyTables: analysisTypes.includes('descriptive') ? frequencyTables : undefined,
      itemDescriptives: analysisTypes.includes('descriptive') ? itemDescriptives : undefined,
      correlation,
      regression,
      ttest,
      anova,
      chisquare,
      moderation,
      paired,
      mannwhitney,
      wilcoxon,
      kruskalwallis,
      twowayanova,
      mediation,
      logistic,
      skippedAnalyses: skippedAnalyses.length ? skippedAnalyses : undefined,
      moderation_runs: moderationRuns.length ? moderationRuns : undefined,
      ttest_runs: ttest_runs.length ? ttest_runs : undefined,
      mannwhitney_runs: mannwhitney_runs.length ? mannwhitney_runs : undefined,
      regression_runs: regression_runs.length ? regression_runs : undefined,
      anova_runs: anova_runs.length ? anova_runs : undefined,
      kruskalwallis_runs: kruskalwallis_runs.length ? kruskalwallis_runs : undefined,
      computedAt: new Date().toISOString()
    }

    const lock = await getLockInfo(supabase, own1.userId, sessionId)
    if (!lock.ok) {
      return NextResponse.json(
        { error: 'Please try again in a moment.' },
        { status: 503 }
      )
    }

    if (lock.locked) {
      const { data: existing } = await supabase
        .from('vault_payloads')
        .select('payload')
        .eq('item_id', lock.itemId)
        .eq('user_id', own1.userId)
        .maybeSingle()
      if (existing?.payload?.interpretation) {
        return NextResponse.json({ locked: true, done: true, status: 'sealed' })
      }
      if (existing?.payload?.results) {
        return NextResponse.json({ locked: true, status: 'calculated' })
      }
      const { error: vErr } = await supabase
        .from('vault_payloads')
        .upsert({
          item_id: lock.itemId,
          user_id: own1.userId,
          payload: { results },
        })
      if (vErr) {
        return NextResponse.json(
          { error: 'Please try again in a moment.' },
          { status: 503 }
        )
      }
      await supabase
        .from('quantitative_analysis_sessions')
        .update({ status: 'calculated' })
        .eq('id', sessionId)
      return NextResponse.json({ locked: true, status: 'calculated' })
    }

    await supabase
      .from('quantitative_analysis_sessions')
      .update({ results, status: 'calculated' })
      .eq('id', sessionId)

    return NextResponse.json({ results })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Calculation failed' }, { status: 500 })
  }
}

// ===== Item-level variable resolution (added: allows single questionnaire items, not just composite constructs, as outcome/continuous variables) =====
function resolveVariableConstruct(id: string, constructs: any[], columnHeaders: string[]): any | null {
  if (!id) return null
  if (id.startsWith('item::')) {
    // PHASE6: accept item::<id>:<col> and item::<id>::<col>
    const _m = id.slice(6).match(/^(.*?)(?:::|:)(\d+)$/)
    const parentId = _m ? _m[1] : ''
    const colIndex = _m ? Number(_m[2]) : NaN
    const parent = constructs.find((c: any) => c.id === parentId)
    if (!parent || Number.isNaN(colIndex)) return null
    const reversed = (parent.reverseIndexes || []).includes(colIndex)
    return {
      ...parent,
      id,
      name: columnHeaders?.[colIndex] || `${parent.name} - Item ${colIndex + 1}`,
      role: parent.role,
      columnIndexes: [colIndex],
      reverseIndexes: reversed ? [colIndex] : [],
      scaleMin: parent.scaleMin,
      scaleMax: parent.scaleMax,
    }
  }
  return constructs.find((c: any) => c.id === id) || null
}
