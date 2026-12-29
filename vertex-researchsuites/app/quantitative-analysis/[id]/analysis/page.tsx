'use client'
import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase';
import TestRecommendation from '../../components/TestRecommendation'
import HelpMeChoose from '../../components/HelpMeChoose'

type AnalysisType = 'descriptive' | 'correlation' | 'regression' | 'ttest' | 'anova' | 'chisquare' | 'paired' | 'mannwhitney' | 'wilcoxon' | 'kruskalwallis' | 'twowayanova' | 'mediation' | 'moderation' | 'logistic'
type Construct = { id: string; name: string; role: string; columnIndexes: number[] }

const ANALYSIS_INFO: Record<AnalysisType, { label: string; description: string }> = {
  descriptive: {
    label: 'Descriptive Statistics',
    description: 'Summarizes each construct with Mean, SD, Min, and Max — the foundation for every study.',
  },
  correlation: {
    label: 'Correlation Analysis',
    description: 'Measures the strength and direction of relationships between two or more constructs.',
  },
  regression: {
    label: 'Regression Analysis',
    description: 'Tests how well your Independent Variable(s) predict your Dependent Variable, with a full 4-table output (Variables Entered/Removed, Model Summary, ANOVA, Coefficients).',
  },
  ttest: {
    label: 'Independent Samples T-Test',
    description: 'Compares the mean of a variable between exactly two groups (e.g., Male vs Female), with Levene\u2019s Test and full SPSS-style output.',
  },
  anova: {
    label: 'One-Way ANOVA',
    description: 'Compares the mean of a variable across three or more groups (e.g., Year 1 vs Year 2 vs Year 3), with Tukey HSD post-hoc test and full SPSS-style output.',
  },
  chisquare: {
    label: 'Chi-Square Test of Independence',
    description: 'Tests whether two categorical variables are related (e.g., Gender vs Preferred Study Mode), with a full Crosstab and Chi-Square Tests table.',
  },
  paired: {
    label: 'Paired-Samples T-Test',
    description: 'Compares two measurements taken from the SAME people (e.g., a before score and an after score), to see if there was a real change.',
  },
  mannwhitney: {
    label: 'Mann-Whitney U Test',
    description: 'Compares two independent groups when your data is not normally distributed - a safer alternative to the T-Test for ranked or skewed scores.',
  },
  wilcoxon: {
    label: 'Wilcoxon Signed-Rank Test',
    description: 'Compares two measurements from the SAME people when your data is not normally distributed - a safer alternative to the Paired T-Test.',
  },
  kruskalwallis: {
    label: 'Kruskal-Wallis Test',
    description: 'Compares three or more independent groups when your data is not normally distributed - a safer alternative to One-Way ANOVA.',
  },
  twowayanova: {
    label: 'Two-Way ANOVA',
    description: 'Tests the effect of TWO grouping variables on an outcome at once (e.g., Gender AND Year Level on Exam Score), plus whether they interact.',
  },
  mediation: {
    label: 'Mediation Analysis (Sobel Test)',
    description: 'Tests whether the effect of one variable on another happens THROUGH a third, in-between variable (e.g., does Study Habits explain why Motivation affects Grades?).',
  },
  moderation: {
    label: 'Moderation Analysis',
    description: 'Tests whether the strength of the relationship between two variables CHANGES depending on a third variable (e.g., does the Motivation-to-Grades link get stronger or weaker depending on Age?).',
  },
  logistic: {
    label: 'Logistic Regression',
    description: 'Predicts a YES/NO outcome (e.g., Pass vs Fail) from one or more variables, rather than a numeric score.',
  },
}

export default function AnalysisTypePage() {
  const params = useParams()
  const router = useRouter()
  const sessionId = params.id as string

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const [rawConstructs, setRawConstructs] = useState<Construct[]>([]);

  const constructs = useMemo<Construct[]>(() => {
    const out: Construct[] = [];
    for (const c of rawConstructs) {
      if (c.role === 'Demographic' && c.columnIndexes && c.columnIndexes.length > 1) {
        c.columnIndexes.forEach((colIndex: number, i: number) => {
          out.push({
            ...c,
            id: `item::${c.id}:${colIndex}`,
            name: `${c.name} - Item ${i + 1}`,
            columnIndexes: [colIndex],
          } as Construct);
        });
      } else {
        out.push(c);
      }
    }
    return out;
  }, [rawConstructs]);
  const [selected, setSelected] = useState<AnalysisType[]>([])

  const [rawData, setRawData] = useState<any[][]>([])
  const [ttestGroupId, setTtestGroupId] = useState('')
  const [ttestOutcomeId, setTtestOutcomeId] = useState('')
  const [anovaGroupId, setAnovaGroupId] = useState('')
  const [anovaOutcomeId, setAnovaOutcomeId] = useState('')
  const [chisquareRowId, setChisquareRowId] = useState('')
  const [corrIvIds, setCorrIvIds] = useState<string[]>([])
  const [corrDvIds, setCorrDvIds] = useState<string[]>([])
  const corrVarIds: string[] = Array.from(new Set([...corrIvIds, ...corrDvIds]))
  const [regIvIds, setRegIvIds] = useState<string[]>([])
  const [regDvIds, setRegDvIds] = useState<string[]>([])
  const [regRuns, setRegRuns] = useState<{ dvId: string; ivIds: string[]; same: boolean }[]>([])
  const regReady = regDvIds.length > 0 && regIvIds.filter((x) => x !== regDvIds[0]).length > 0
  const regPrimaryIvs = regReady ? regIvIds.filter((x) => x !== regDvIds[0]) : []
  const regExtraRuns = regReady ? [
    ...regDvIds.slice(1).map((d) => ({ dvId: d, ivIds: regIvIds.filter((x) => x !== d) })),
    ...regRuns.filter((r) => r.dvId && (r.same ? regIvIds.length > 0 : r.ivIds.length > 0)).map((r) => ({ dvId: r.dvId, ivIds: r.same ? regIvIds : r.ivIds })),
  ].filter((r) => r.ivIds.length > 0).slice(0, 4) : []
  const [chisquareColId, setChisquareColId] = useState('')
  const [includeSpearman, setIncludeSpearman] = useState(false)
  const [tailType, setTailType] = useState<'two' | 'one'>('two')
  const [partialOn, setPartialOn] = useState(false)
  const [binaryOn, setBinaryOn] = useState(false)
  const [binaryVarIds, setBinaryVarIds] = useState<string[]>([])
  const [itemOn, setItemOn] = useState(false)
  const [itemVarIds, setItemVarIds] = useState<string[]>([])
  const [partialCtlIds, setPartialCtlIds] = useState<string[]>([])
  const [pairedGroup1Id, setPairedGroup1Id] = useState('')
  const [pairedGroup2Id, setPairedGroup2Id] = useState('')
  const [mannwhitneyGroupId, setMannwhitneyGroupId] = useState('')
  const [mannwhitneyOutcomeId, setMannwhitneyOutcomeId] = useState('')
  const [wilcoxonGroup1Id, setWilcoxonGroup1Id] = useState('')
  const [wilcoxonGroup2Id, setWilcoxonGroup2Id] = useState('')
  const [kruskalGroupId, setKruskalGroupId] = useState('')
  const [kruskalOutcomeId, setKruskalOutcomeId] = useState('')
  const [twowayFactorAId, setTwowayFactorAId] = useState('')
  const [twowayFactorBId, setTwowayFactorBId] = useState('')
  const [twowayOutcomeId, setTwowayOutcomeId] = useState('')
  const [mediationPredictorId, setMediationPredictorId] = useState('')
  const [mediationMediatorId, setMediationMediatorId] = useState('')
  const [mediationOutcomeId, setMediationOutcomeId] = useState('')
  const [moderationPredictorId, setModerationPredictorId] = useState('')
  const [moderationModeratorId, setModerationModeratorId] = useState('')
  const [moderatorOrdered, setModeratorOrdered] = useState(false) // PHASE8M
  const [moderationOutcomeId, setModerationOutcomeId] = useState('')
  const [testExtra, setTestExtra] = useState<Record<string, { g: string; o: string }[]>>({ ttest: [{ g: '', o: '' }, { g: '', o: '' }], mannwhitney: [{ g: '', o: '' }, { g: '', o: '' }], anova: [{ g: '', o: '' }, { g: '', o: '' }], kruskalwallis: [{ g: '', o: '' }, { g: '', o: '' }] }) // PHASE8F1
  const [modExtra, setModExtra] = useState<{ p: string; m: string; o: string; c?: boolean }[]>([{ p: '', m: '', o: '' }, { p: '', m: '', o: '' }])

  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase
        .from('quantitative_analysis_sessions')
        .select('constructs, analysis_type, raw_data, ttest_config, anova_config, chisquare_config, paired_config, mannwhitney_config, wilcoxon_config, kruskalwallis_config, twowayanova_config, mediation_config, moderation_config, chapter3_file_path, chapter3_link, chapter3_extraction, research_framework')
        .eq('id', sessionId)
        .single()

      if (error || !data) {
        setErrorMsg('Could not load this session. Please go back and complete column mapping first.')
        setLoading(false)
        return
      }

      setRawConstructs(data.constructs || [])
      setRawData(data.raw_data || [])
      if (data.analysis_type && Array.isArray(data.analysis_type)) {
        setSelected(data.analysis_type)
      }
      {
        const f1mk = (cfg: any) => [0, 1].map((i) => { const x = Array.isArray(cfg?.extraRuns) ? cfg.extraRuns[i] : null; return x ? { g: x.groupConstructId || '', o: x.outcomeConstructId || '' } : { g: '', o: '' } })
        setTestExtra({ ttest: f1mk(data.ttest_config), mannwhitney: f1mk(data.mannwhitney_config), anova: f1mk(data.anova_config), kruskalwallis: f1mk(data.kruskalwallis_config) })
      }
      if (data.ttest_config) {
        setTtestGroupId(data.ttest_config.groupConstructId || '')
        setTtestOutcomeId(data.ttest_config.outcomeConstructId || '')
      }
      if (data.anova_config) {
        setAnovaGroupId(data.anova_config.groupConstructId || '')
        setAnovaOutcomeId(data.anova_config.outcomeConstructId || '')
      }
      if (data.chisquare_config) {
        setChisquareRowId(data.chisquare_config.rowConstructId || '')
        setChisquareColId(data.chisquare_config.colConstructId || '')
      }
      if (data.paired_config) {
        setPairedGroup1Id(data.paired_config.group1ConstructId || '')
        setPairedGroup2Id(data.paired_config.group2ConstructId || '')
      }
      if (data.mannwhitney_config) {
        setMannwhitneyGroupId(data.mannwhitney_config.groupConstructId || '')
        setMannwhitneyOutcomeId(data.mannwhitney_config.outcomeConstructId || '')
      }
      if (data.wilcoxon_config) {
        setWilcoxonGroup1Id(data.wilcoxon_config.group1ConstructId || '')
        setWilcoxonGroup2Id(data.wilcoxon_config.group2ConstructId || '')
      }
      if (data.kruskalwallis_config) {
        setKruskalGroupId(data.kruskalwallis_config.groupConstructId || '')
        setKruskalOutcomeId(data.kruskalwallis_config.outcomeConstructId || '')
      }
      if (data.twowayanova_config) {
        setTwowayFactorAId(data.twowayanova_config.factorAConstructId || '')
        setTwowayFactorBId(data.twowayanova_config.factorBConstructId || '')
        setTwowayOutcomeId(data.twowayanova_config.outcomeConstructId || '')
      }
      if (data.mediation_config) {
        setMediationPredictorId(data.mediation_config.predictorConstructId || '')
        setMediationMediatorId(data.mediation_config.mediatorConstructId || '')
        setMediationOutcomeId(data.mediation_config.outcomeConstructId || '')
      }
      if (data.moderation_config) {
        setModerationPredictorId(data.moderation_config.predictorConstructId || '')
        setModerationModeratorId(data.moderation_config.moderatorConstructId || '')
        setModerationOutcomeId(data.moderation_config.outcomeConstructId || '')
        setModeratorOrdered(data.moderation_config.moderatorCoding === 'numeric')
        setModExtra([0, 1].map((i) => { const x = (Array.isArray(data.moderation_config.extraRuns) ? data.moderation_config.extraRuns : [])[i]; return x ? { p: x.predictorConstructId || '', m: x.moderatorConstructId || '', o: x.outcomeConstructId || '', c: x.moderatorCoding === 'numeric' } : { p: '', m: '', o: '' } }))
      }
      setLoading(false)
    }
    load()
  }, [sessionId])

  useEffect(() => {
    if (!sessionId) return

    const prepareResearchFramework = async () => {
      try {
        const { data, error } = await supabase
          .from('quantitative_analysis_sessions')
          .select('chapter3_file_path, chapter3_link, chapter3_extraction, research_framework')
          .eq('id', sessionId)
          .single()

        if (error || !data) return

        const hasChapter3Source = !!(data.chapter3_file_path || data.chapter3_link)
        if (!hasChapter3Source) return // Nothing to extract; manual picker path handles this.

        if (!data.chapter3_extraction) {
          const extractRes = await fetch('/api/quantitative-analysis/extract-chapter3', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
          const extractData = await extractRes.json()
          if (extractData.extractionFailed) return // Graceful fallback: leave manual picker as the path.
        }

        if (!data.research_framework) {
          await fetch('/api/quantitative-analysis/build-research-framework', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId }),
          })
        }
      } catch (err) {
        console.error('Chapter 3 auto-extraction/framework build failed silently:', err)
        // Intentionally swallow: TestRecommendation already handles a missing
        // research_framework by falling back to the data-driven recommendation
        // and the manual picker, so this must never block the page.
      }
    }

    prepareResearchFramework()
  }, [sessionId])

  const ivConstructs = constructs.filter((c) => c.role === 'IV')
  const dvConstructs = constructs.filter((c) => c.role === 'DV')
  const ivCount = ivConstructs.length
  const dvCount = dvConstructs.length
  const hasDemographic = constructs.some((c) => c.role === 'Demographic')

  // A construct is eligible as a t-test grouping variable only if it uses
  // exactly ONE column (matches SPSS: every variable is a single column)
  // AND that column has exactly 2 distinct non-empty values in the data.
  function getDistinctValues(colIndex: number): string[] {
    const seen = new Set<string>()
    rawData.forEach((row) => {
      const val = row[colIndex]
      if (val === null || val === undefined || String(val).trim() === '') return
      seen.add(String(val).trim())
    })
    return Array.from(seen)
  }

  const groupEligibleConstructs = constructs
    .filter((c) => c.columnIndexes && c.columnIndexes.length === 1)
    .map((c) => ({ ...c, distinctValues: getDistinctValues(c.columnIndexes[0]) }))
    .filter((c) => c.distinctValues.length === 2)

  // Outcome variable for t-test: any construct NOT chosen as the grouping variable
  const outcomeEligibleConstructs = constructs.filter((c) => c.id !== ttestGroupId)

  // A construct is eligible as an ANOVA grouping variable if it uses exactly ONE
  // column AND that column has 3 or more distinct non-empty values in the data.
  const groupEligibleConstructsAnova = constructs
    .filter((c) => c.columnIndexes && c.columnIndexes.length === 1)
    .map((c) => ({ ...c, distinctValues: getDistinctValues(c.columnIndexes[0]) }))
    .filter((c) => c.distinctValues.length >= 3)

  const outcomeEligibleConstructsAnova = constructs.filter((c) => c.id !== anovaGroupId)

  // Scale/numeric constructs usable as a Predictor/Mediator/Moderator/Outcome/
  // paired-measurement (anything that isn't Demographic and has data mapped to it)
  const numericEligibleConstructs = constructs.filter((c) => c.role !== 'Demographic' && c.columnIndexes && c.columnIndexes.length > 0)
  const demographicEligibleConstructs = constructs.filter((c) => c.role === 'Demographic' && c.columnIndexes && c.columnIndexes.length > 0)
  // PHASE8F1 helpers
  const f1Clean = (t: string) => (testExtra[t] || []).filter((r) => r.g && r.o).map((r) => ({ groupConstructId: r.g, outcomeConstructId: r.o }))
  const renderExtraRuns = (t: 'ttest' | 'mannwhitney' | 'anova' | 'kruskalwallis') => {
    const useAnova = t === 'anova' || t === 'kruskalwallis'
    const groups: any[] = useAnova ? groupEligibleConstructsAnova : groupEligibleConstructs
    const runsX = testExtra[t] || []
    const setRun = (i: number, patch: { g?: string; o?: string }) =>
      setTestExtra((prev) => ({ ...prev, [t]: (prev[t] || []).map((r, ri) => (ri === i ? { ...r, ...patch } : r)) }))
    const selStyle: any = { width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }
    const lblStyle: any = { color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }
    return (
      <div>
        {runsX.map((r, ri) => (
          <div key={ri} style={{ borderTop: '1px solid #E5E5E5', marginTop: '10px', paddingTop: '10px' }}>
            <div style={{ color: '#333333', fontSize: '12px', fontWeight: 700, marginBottom: '8px' }}>{'Run ' + (ri + 2) + ' (optional)'}</div>
            <label style={lblStyle}>Grouping variable</label>
            <select value={r.g} onChange={(e) => setRun(ri, e.target.value === r.o ? { g: e.target.value, o: '' } : { g: e.target.value })} style={selStyle}>
              <option value="">Select a grouping variable...</option>
              {groups.map((c: any) => (<option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(useAnova ? ', ' : ' vs ')})</option>))}
            </select>
            <label style={lblStyle}>Outcome variable</label>
            <select value={r.o} onChange={(e) => setRun(ri, { o: e.target.value })} disabled={!r.g} style={selStyle}>
              <option value="">Select an outcome variable...</option>
              {constructs.filter((c: any) => c.id !== r.g).map((c: any) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
            {(r.g || r.o) && (
              <button type="button" onClick={() => setRun(ri, { g: '', o: '' })} style={{ background: 'none', border: 'none', color: '#777777', fontSize: '11px', cursor: 'pointer', padding: 0, marginBottom: '6px' }}>Clear this run</button>
            )}
          </div>
        ))}
      </div>
    )
  }
  const roleEligibleConstructs = [...numericEligibleConstructs, ...demographicEligibleConstructs]

  // A binary DV (exactly 2 distinct values) is required for logistic regression
  const binaryDvConstructs = dvConstructs.filter((c) => c.columnIndexes && c.columnIndexes.length === 1 && getDistinctValues(c.columnIndexes[0]).length === 2)

  // A construct is eligible for Chi-Square if it uses exactly ONE column
  // AND that column has 2 or more distinct non-empty values in the data.
  const chisquareEligibleConstructs = constructs
    .filter((c) => c.columnIndexes && c.columnIndexes.length === 1)
    .map((c) => ({ ...c, distinctValues: getDistinctValues(c.columnIndexes[0]) }))
    .filter((c) => c.distinctValues.length >= 2)

  const chisquareColEligibleConstructs = chisquareEligibleConstructs.filter((c) => c.id !== chisquareRowId)

  const availability: Record<AnalysisType, { available: boolean; reason: string }> = {
    descriptive: {
      available: constructs.length > 0,
      reason: 'No constructs found. Please complete column mapping first.',
    },
    correlation: {
      available: constructs.filter((c) => c.role === 'IV' || c.role === 'DV').length >= 2,
      reason: 'Need at least 2 IV/DV constructs to correlate.',
    },
    regression: {
      available: ivCount >= 1 && dvCount === 1,
      reason: 'Need at least 1 Independent Variable and exactly 1 Dependent Variable.',
    },
    ttest: {
      available: groupEligibleConstructs.length > 0 && constructs.length >= 2,
      reason: 'Need a single-column variable with exactly 2 distinct values (e.g., Gender) to group by.',
    },
    anova: {
      available: groupEligibleConstructsAnova.length > 0 && constructs.length >= 2,
      reason: 'Need a single-column variable with 3 or more distinct values (e.g., Year Level) to group by.',
    },
    chisquare: {
      available: chisquareEligibleConstructs.length >= 2,
      reason: 'Need at least 2 categorical, single-column variables with 2 or more distinct values each.',
    },
    paired: {
      available: numericEligibleConstructs.length >= 2,
      reason: 'Need at least 2 scale variables representing the same measurement taken twice (e.g., Pre-Test Score and Post-Test Score).',
    },
    mannwhitney: {
      available: groupEligibleConstructs.length > 0 && constructs.length >= 2,
      reason: 'Need a single-column variable with exactly 2 distinct values (e.g., Gender) to group by.',
    },
    wilcoxon: {
      available: numericEligibleConstructs.length >= 2,
      reason: 'Need at least 2 scale variables representing the same measurement taken twice (e.g., Pre-Test Score and Post-Test Score).',
    },
    kruskalwallis: {
      available: groupEligibleConstructsAnova.length > 0 && constructs.length >= 2,
      reason: 'Need a single-column variable with 3 or more distinct values (e.g., Year Level) to group by.',
    },
    twowayanova: {
      available: groupEligibleConstructsAnova.length + groupEligibleConstructs.length >= 2 && constructs.length >= 3,
      reason: 'Need at least 2 separate grouping variables (each with 2 or more distinct values, e.g., Gender AND Year Level) plus a numeric outcome.',
    },
    mediation: {
      available: numericEligibleConstructs.length >= 3,
      reason: 'Need at least 3 distinct scale variables: a Predictor, a Mediator (the in-between variable), and an Outcome.',
    },
    moderation: {
      available: numericEligibleConstructs.length >= 3,
      reason: 'Need at least 3 distinct scale variables: a Predictor, a Moderator (the variable that changes the relationship), and an Outcome.',
    },
    logistic: {
      available: ivCount >= 1 && binaryDvConstructs.length >= 1,
      reason: 'Need at least 1 Independent Variable and a Dependent Variable with exactly 2 outcomes (e.g., Pass/Fail).',
    },
  }

  function toggleType(type: AnalysisType) {
    setSelected((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    )
    setErrorMsg('')
  }

  async function handleContinue() {
    if (selected.length === 0) {
      setErrorMsg('Please select at least one analysis type.')
      return
    }

    if (selected.includes('correlation') && corrVarIds.length === 1) {
      setErrorMsg('Please pick at least 2 variables for correlation, or untick them all to use every variable.')
      return
    }

    if (selected.includes('ttest')) {
      if (!ttestGroupId) {
        setErrorMsg('Please choose a grouping variable for the t-test (must have exactly 2 groups).')
        return
      }
      if (!ttestOutcomeId) {
        setErrorMsg('Please choose an outcome variable for the t-test.')
        return
      }
    }

    if (selected.includes('anova')) {
      if (!anovaGroupId) {
        setErrorMsg('Please choose a grouping variable for the ANOVA (must have 3 or more groups).')
        return
      }
      if (!anovaOutcomeId) {
        setErrorMsg('Please choose an outcome variable for the ANOVA.')
        return
      }
    }

    if (selected.includes('chisquare')) {
      if (!chisquareRowId) {
        setErrorMsg('Please choose the first variable for the Chi-Square test.')
        return
      }
      if (!chisquareColId) {
        setErrorMsg('Please choose the second variable for the Chi-Square test.')
        return
      }
    }

    if (selected.includes('paired')) {
      if (!pairedGroup1Id || !pairedGroup2Id) {
        setErrorMsg('Please choose both measurements for the Paired T-Test.')
        return
      }
    }
    if (selected.includes('mannwhitney')) {
      if (!mannwhitneyGroupId || !mannwhitneyOutcomeId) {
        setErrorMsg('Please choose a grouping and outcome variable for the Mann-Whitney U Test.')
        return
      }
    }
    if (selected.includes('wilcoxon')) {
      if (!wilcoxonGroup1Id || !wilcoxonGroup2Id) {
        setErrorMsg('Please choose both measurements for the Wilcoxon Signed-Rank Test.')
        return
      }
    }
    if (selected.includes('kruskalwallis')) {
      if (!kruskalGroupId || !kruskalOutcomeId) {
        setErrorMsg('Please choose a grouping and outcome variable for the Kruskal-Wallis Test.')
        return
      }
    }
    if (selected.includes('twowayanova')) {
      if (!twowayFactorAId || !twowayFactorBId || !twowayOutcomeId) {
        setErrorMsg('Please choose both grouping variables and an outcome for the Two-Way ANOVA.')
        return
      }
    }
    const f1Defs: { t: string; label: string; g: string; o: string; list: any[] }[] = [
      { t: 'ttest', label: 't-test', g: ttestGroupId, o: ttestOutcomeId, list: groupEligibleConstructs },
      { t: 'mannwhitney', label: 'Mann-Whitney U Test', g: mannwhitneyGroupId, o: mannwhitneyOutcomeId, list: groupEligibleConstructs },
      { t: 'anova', label: 'ANOVA', g: anovaGroupId, o: anovaOutcomeId, list: groupEligibleConstructsAnova },
      { t: 'kruskalwallis', label: 'Kruskal-Wallis Test', g: kruskalGroupId, o: kruskalOutcomeId, list: groupEligibleConstructsAnova },
    ]
    for (const d of f1Defs) {
      if (!(selected as string[]).includes(d.t)) continue
      const seenRuns: string[] = [d.g + '|' + d.o]
      const runsX = testExtra[d.t] || []
      for (let i = 0; i < runsX.length; i++) {
        const r = runsX[i]
        if (!r.g && !r.o) continue
        const nm = 'Run ' + (i + 2) + ' for the ' + d.label
        if (!r.g || !r.o) { setErrorMsg('Please complete or clear ' + nm + '.'); return }
        if (r.g === r.o) { setErrorMsg(nm + ' uses the same variable as grouping and outcome.'); return }
        if (!d.list.some((c: any) => c.id === r.g)) { setErrorMsg(nm + ' uses a grouping variable that is not valid for this test.'); return }
        const k = r.g + '|' + r.o
        if (seenRuns.includes(k)) { setErrorMsg(nm + ' repeats another run. Please choose a different combination.'); return }
        seenRuns.push(k)
      }
    }
    if (selected.includes('mediation')) {
      if (!mediationPredictorId || !mediationMediatorId || !mediationOutcomeId) {
        setErrorMsg('Please choose the Predictor, Mediator, and Outcome for the Mediation Analysis.')
        return
      }
    }
    if (selected.includes('moderation')) {
      if (!moderationPredictorId || !moderationModeratorId || !moderationOutcomeId || modExtra.some((r) => (r.p || r.m || r.o) && !(r.p && r.m && r.o))) {
        setErrorMsg('Please choose the Predictor, Moderator, and Outcome for the Moderation Analysis.')
        return
      }
    }

    setSaving(true)
    setErrorMsg('')

    const { error } = await supabase
      .from('quantitative_analysis_sessions')
      .update({
        analysis_type: selected,
        ttest_config: selected.includes('ttest')
          ? { groupConstructId: ttestGroupId, outcomeConstructId: ttestOutcomeId, extraRuns: f1Clean('ttest') }
          : null,
        anova_config: selected.includes('anova')
          ? { groupConstructId: anovaGroupId, outcomeConstructId: anovaOutcomeId, extraRuns: f1Clean('anova') }
          : null,
        chisquare_config: selected.includes('chisquare')
          ? { rowConstructId: chisquareRowId, colConstructId: chisquareColId }
          : null,
        correlation_config: (selected.includes('correlation') || selected.includes('regression'))
            ? { includeSpearman, tailType, partialOn: selected.includes('correlation') && partialOn, partialControlIds: selected.includes('correlation') && partialOn ? partialCtlIds : [], binaryOn: selected.includes('correlation') && binaryOn && binaryVarIds.length > 0, binaryVarId: selected.includes('correlation') && binaryOn && binaryVarIds.length > 0 ? binaryVarIds[0] : '', binaryVarIds: selected.includes('correlation') && binaryOn ? binaryVarIds : [], itemOn: selected.includes('correlation') && itemOn && itemVarIds.length > 0, itemVarId: selected.includes('correlation') && itemOn && itemVarIds.length > 0 ? itemVarIds[0] : '', itemVarIds: selected.includes('correlation') && itemOn ? itemVarIds : [], corrVarIds: selected.includes('correlation') ? corrVarIds : [], regIvIds: selected.includes('regression') ? regPrimaryIvs : [], regDvId: selected.includes('regression') && regReady ? regDvIds[0] : '', regRunsMore: selected.includes('regression') ? regExtraRuns : [] }
            : null,
        paired_config: selected.includes('paired')
          ? { group1ConstructId: pairedGroup1Id, group2ConstructId: pairedGroup2Id }
          : null,
        mannwhitney_config: selected.includes('mannwhitney')
          ? { groupConstructId: mannwhitneyGroupId, outcomeConstructId: mannwhitneyOutcomeId, extraRuns: f1Clean('mannwhitney') }
          : null,
        wilcoxon_config: selected.includes('wilcoxon')
          ? { group1ConstructId: wilcoxonGroup1Id, group2ConstructId: wilcoxonGroup2Id }
          : null,
        kruskalwallis_config: selected.includes('kruskalwallis')
          ? { groupConstructId: kruskalGroupId, outcomeConstructId: kruskalOutcomeId, extraRuns: f1Clean('kruskalwallis') }
          : null,
        twowayanova_config: selected.includes('twowayanova')
          ? { factorAConstructId: twowayFactorAId, factorBConstructId: twowayFactorBId, outcomeConstructId: twowayOutcomeId }
          : null,
        mediation_config: selected.includes('mediation')
          ? { predictorConstructId: mediationPredictorId, mediatorConstructId: mediationMediatorId, outcomeConstructId: mediationOutcomeId }
          : null,
        moderation_config: selected.includes('moderation')
          ? { predictorConstructId: moderationPredictorId, moderatorConstructId: moderationModeratorId, outcomeConstructId: moderationOutcomeId, moderatorCoding: (moderatorOrdered && demographicEligibleConstructs.some((c: any) => c.id === moderationModeratorId)) ? 'numeric' : undefined, extraRuns: modExtra.filter((r) => r.p && r.m && r.o).map((r) => ({ predictorConstructId: r.p, moderatorConstructId: r.m, outcomeConstructId: r.o, moderatorCoding: (r.c && demographicEligibleConstructs.some((c: any) => c.id === r.m)) ? 'numeric' : undefined })) }
          : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', sessionId)

    if (error) {
      setErrorMsg('Something went wrong saving your analysis selection. Please try again.')
      setSaving(false)
      return
    }

    router.push(`/quantitative-analysis/${sessionId}/sections`)
  }

  if (loading) {
    return (
      <div style={{ backgroundColor: '#F9F9F9', minHeight: '100vh', padding: '40px 20px', textAlign: 'center' }}>
        <p style={{ color: '#777777', fontSize: '14px' }}>Loading your data...</p>
      </div>
    )
  }

  return (
    <div style={{ backgroundColor: '#F9F9F9', minHeight: '100vh', padding: '24px 20px' }}>
      <h1 style={{ color: '#333333', fontSize: '20px', fontWeight: 700, marginBottom: '4px' }}>
        Choose Your Analysis
      </h1>
      <p style={{ color: '#777777', fontSize: '13px', marginBottom: '20px' }}>
        Step 8 of 10 — Based on your constructs, select the type(s) of analysis you need. You can choose more than one.
      </p>

      <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', padding: '16px', border: '1px solid #EEEEEE', marginBottom: '16px' }}>
        <p style={{ color: '#333333', fontSize: '13px', fontWeight: 600, marginBottom: '10px' }}>Your Constructs</p>
              <HelpMeChoose sessionId={sessionId} testFor={(id) => groupEligibleConstructs.some((c) => c.id === id) ? 'ttest' : groupEligibleConstructsAnova.some((c) => c.id === id) ? 'anova' : null} onUse={(x: any) => {
                const tick = () => setSelected((prev) => Array.from(new Set([...prev, 'descriptive' as AnalysisType, x.test as AnalysisType])))
                const inList = (l: any[], id: string) => l.some((c: any) => c.id === id)
                if (x.test === 'paired' || x.test === 'wilcoxon') {
                  const a = x.predictorIds[0], b = x.outcomeId, isP = x.test === 'paired'
                  if (!inList(numericEligibleConstructs, a) || !inList(numericEligibleConstructs, b)) return false
                  const c1 = isP ? pairedGroup1Id : wilcoxonGroup1Id
                  const c2 = isP ? pairedGroup2Id : wilcoxonGroup2Id
                  if (c1 && c2 && (c1 !== a || c2 !== b)) return false
                  ;(isP ? setPairedGroup1Id : setWilcoxonGroup1Id)(a)
                  ;(isP ? setPairedGroup2Id : setWilcoxonGroup2Id)(b)
                  tick()
                  return true
                }
                if (x.test === 'mannwhitney' || x.test === 'kruskalwallis') {
                  const g = x.predictorIds[0], o = x.outcomeId, isM = x.test === 'mannwhitney'
                  const g1 = isM ? mannwhitneyGroupId : kruskalGroupId
                  const o1 = isM ? mannwhitneyOutcomeId : kruskalOutcomeId
                  if (!g1 || !o1) {
                    ;(isM ? setMannwhitneyGroupId : setKruskalGroupId)(g)
                    ;(isM ? setMannwhitneyOutcomeId : setKruskalOutcomeId)(o)
                  } else if (g1 !== g || o1 !== o) {
                    const rows = [...((testExtra as any)[x.test] || [])]
                    if (!rows.some((r: any) => r.g === g && r.o === o)) {
                      const i = rows.findIndex((r: any) => !r.g && !r.o)
                      if (i >= 0) rows[i] = { g, o }
                      else if (rows.length < 2) rows.push({ g, o })
                      else return false
                      setTestExtra((p) => ({ ...p, [x.test]: rows }))
                    }
                  }
                  tick()
                  return true
                }
                if (x.test === 'twowayanova') {
                  const [a, b] = x.predictorIds, o = x.outcomeId
                  if (!inList(chisquareEligibleConstructs, a) || !inList(chisquareEligibleConstructs, b) || !inList(numericEligibleConstructs, o)) return false
                  if (twowayFactorAId && twowayFactorBId && twowayOutcomeId && [twowayFactorAId, twowayFactorBId, twowayOutcomeId].join() !== [a, b, o].join()) return false
                  setTwowayFactorAId(a)
                  setTwowayFactorBId(b)
                  setTwowayOutcomeId(o)
                  tick()
                  return true
                }
                if (x.test === 'chisquare') {
                  const r = x.predictorIds[0], c = x.outcomeId
                  if (![r, c].every((id) => chisquareEligibleConstructs.some((v: any) => v.id === id && v.distinctValues.length >= 2))) return false
                  if (chisquareRowId && chisquareColId && (chisquareRowId !== r || chisquareColId !== c)) return false
                  setChisquareRowId(r)
                  setChisquareColId(c)
                  setSelected((prev) => Array.from(new Set([...prev, 'descriptive' as AnalysisType, 'chisquare' as AnalysisType])))
                  return true
                }
                if (x.test === 'mediation' || x.test === 'moderation') {
                  const med = x.test === 'mediation'
                  const p = x.predictorIds[0], m = x.midId, o = x.outcomeId
                  const has = (l: any[], id: string) => l.some((c: any) => c.id === id)
                  if (!has(roleEligibleConstructs, p) || !has(med ? numericEligibleConstructs : roleEligibleConstructs, m) || !has(numericEligibleConstructs, o)) return false
                  const cur = med ? [mediationPredictorId, mediationMediatorId, mediationOutcomeId] : [moderationPredictorId, moderationModeratorId, moderationOutcomeId]
                  if (cur.every(Boolean) && cur.join() !== [p, m, o].join()) return false
                  ;(med ? setMediationPredictorId : setModerationPredictorId)(p)
                  ;(med ? setMediationMediatorId : setModerationModeratorId)(m)
                  ;(med ? setMediationOutcomeId : setModerationOutcomeId)(o)
                  setSelected((prev) => Array.from(new Set([...prev, 'descriptive' as AnalysisType, x.test as AnalysisType])))
                  return true
                }
                setSelected((prev) => Array.from(new Set([...prev, 'descriptive' as AnalysisType, x.test as AnalysisType])))
                if (x.test === 'ttest' || x.test === 'anova') {
                  const g = x.predictorIds[0], o = x.outcomeId, isT = x.test === 'ttest'
                  const g1 = isT ? ttestGroupId : anovaGroupId
                  const o1 = isT ? ttestOutcomeId : anovaOutcomeId
                  if (!g1 || !o1) {
                    ;(isT ? setTtestGroupId : setAnovaGroupId)(g)
                    ;(isT ? setTtestOutcomeId : setAnovaOutcomeId)(o)
                  } else if (g1 !== g || o1 !== o) {
                    setTestExtra((p) => {
                      const rows = [...(p[x.test] || [])]
                      if (rows.some((r) => r.g === g && r.o === o)) return p
                      const i = rows.findIndex((r) => !r.g && !r.o)
                      if (i >= 0) rows[i] = { g, o }
                      else if (rows.length < 2) rows.push({ g, o })
                      return { ...p, [x.test]: rows }
                    })
                  }
                } else if (x.test === 'correlation') {
                  setCorrIvIds((p) => Array.from(new Set([...p, ...x.predictorIds])))
                  setCorrDvIds((p) => Array.from(new Set([...p, x.outcomeId])))
                } else if (!regDvIds.length) {
                  setRegDvIds([x.outcomeId])
                  setRegIvIds(x.predictorIds)
                } else {
                  const same = (d: string, ivs: string[]) => d === x.outcomeId && ivs.length === x.predictorIds.length && ivs.every((i) => x.predictorIds.includes(i))
                  if (!same(regDvIds[0], regIvIds) && !regRuns.some((r) => same(r.dvId, r.ivIds)) && regRuns.length < 4)
                    setRegRuns([...regRuns, { dvId: x.outcomeId, ivIds: x.predictorIds, same: false }])
                }
              }} />
              <TestRecommendation sessionId={sessionId} onSelect={(test) => setSelected((prev) => Array.from(new Set([...prev, test as AnalysisType])))} onManual={() => {}} />
        <p style={{ color: '#777777', fontSize: '12px', margin: 0 }}>
          {ivCount} Independent Variable{ivCount !== 1 ? 's' : ''} &middot; {dvCount} Dependent Variable{dvCount !== 1 ? 's' : ''}
          {hasDemographic ? ' \u00b7 Demographics included' : ''}
        </p>
      </div>

      <p style={{ padding: 12, border: '2px solid #D4AF37', borderRadius: 8, fontWeight: 700 }}>Always tick Descriptive Analysis, even if it is not suggested. It is the foundation of your study.</p>
      {Object.keys(ANALYSIS_INFO).map((type) => {
        const info = ANALYSIS_INFO[type as AnalysisType]
        const avail = availability[type as AnalysisType]
        const isSelected = selected.includes(type as AnalysisType)

        return (
          <div
            key={type}
            onClick={() => toggleType(type as AnalysisType)}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '16px',
              border: isSelected ? '2px solid #D4AF37' : '1px solid #EEEEEE',
              marginBottom: '12px',
              opacity: avail.available ? 1 : 0.5,
              cursor: avail.available ? 'pointer' : 'not-allowed',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
              <p style={{ color: '#333333', fontSize: '14px', fontWeight: 700, margin: 0 }}>{info.label}</p>
              <input
                type="checkbox"
                checked={isSelected}
                disabled={!avail.available}
                onChange={() => toggleType(type as AnalysisType)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            <p style={{ color: '#777777', fontSize: '12px', margin: 0 }}>
              {avail.available ? info.description : avail.reason}
            </p>

            {type === 'correlation' && isSelected && avail.available && (
              <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '10px 12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 600, margin: '0 0 6px' }}>Choose the variables for correlation. Tick under Independent, Dependent, or both (at least 2 in total). Leave all unticked to use every variable.</p>
<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
<div>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px' }}>Independent variables</p>
{[...ivConstructs, ...dvConstructs].map((c) => (
<label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={corrIvIds.includes(c.id)} onChange={(e) => setCorrIvIds(e.target.checked ? [...corrIvIds, c.id] : corrIvIds.filter((x) => x !== c.id))} />
<span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
</label>
))}
</div>
<div>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px' }}>Dependent variables</p>
{[...ivConstructs, ...dvConstructs].map((c) => (
<label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={corrDvIds.includes(c.id)} onChange={(e) => setCorrDvIds(e.target.checked ? [...corrDvIds, c.id] : corrDvIds.filter((x) => x !== c.id))} />
<span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
</label>
))}
</div>
</div>

                  <p style={{ color: '#333333', fontSize: '12px', margin: '10px 0 4px 0' }}>
                    Pearson correlation runs by default. Only turn on Spearman if your data is ranked/ordinal or you specifically need a non-parametric test.
                  </p>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '10px' }}>
                    <input
                      type="checkbox"
                      checked={includeSpearman}
                      onChange={(e) => setIncludeSpearman(e.target.checked)}
                    />
                    <span style={{ color: '#555555', fontSize: '12px' }}>Also run Spearman's rank correlation (optional)</span>
                  </label>
                  <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>
                    Significance test
                  </label>
                  <select
                    value={tailType}
                    onChange={(e) => setTailType(e.target.value as 'two' | 'one')}
                    style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}
                  >
                    <option value="two">Two-tailed (default - use this unless you're sure)</option>
                    <option value="one">One-tailed (only if your hypothesis predicts a direction, e.g. "X increases Y")</option>
                  </select>
                  <p style={{ color: '#777777', fontSize: '11px', margin: '6px 0 0 0' }}>
                    Not sure? Stick with two-tailed - it's the safer, standard choice for most student research and doesn't assume a direction of effect.
                  </p>
                  <div style={{ marginTop: '12px' }}>
                  <p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px 0' }}>Type of correlation</p>
                  <p style={{ color: '#555555', fontSize: '12px', margin: '0 0 6px 0' }}>Bivariate correlation (Pearson) between the constructs you ticked above is always reported, with r, significance and N for each pair. You can also ask for a partial correlation, which shows the link between two variables after removing the effect of one or more control variables.</p>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <input type="checkbox" checked={partialOn} onChange={(e) => setPartialOn(e.target.checked)} />
                  <span style={{ color: '#555555', fontSize: '12px' }}>Also run partial correlation</span>
                  </label>
                  {partialOn && (
                  <div style={{ marginLeft: '4px' }}>
                  <p style={{ color: '#333333', fontSize: '12px', fontWeight: 600, margin: '4px 0 6px 0' }}>Control for:</p>
                  {[...ivConstructs, ...dvConstructs].map((c) => (
                  <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <input type="checkbox" checked={partialCtlIds.includes(c.id)} onChange={(e) => setPartialCtlIds(e.target.checked ? [...partialCtlIds, c.id] : partialCtlIds.filter((x) => x !== c.id))} />
                  <span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
                  </label>
                  ))}
                  {partialCtlIds.length === 0 && (<p style={{ color: '#777777', fontSize: '11px', margin: '4px 0 0 0' }}>Tick at least one control variable to see the partial correlation table. Controls are not correlated with each other in that table.</p>)}
                  </div>
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <input type="checkbox" checked={itemOn} onChange={(e) => setItemOn(e.target.checked)} />
                    <span style={{ color: '#555555', fontSize: '12px' }}>Also run item-level and item-total correlation (a construct with 2 or more items)</span>
                  </label>
                  {itemOn && (
                    <div style={{ marginLeft: '4px', marginBottom: '6px' }}>
                      {constructs.filter((c: any) => c.role !== 'Demographic' && c.columnIndexes && c.columnIndexes.length >= 2).map((c: any) => (
                        <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <input type="checkbox" checked={itemVarIds.includes(c.id)} onChange={(e) => setItemVarIds(e.target.checked ? [...itemVarIds, c.id] : itemVarIds.filter((x) => x !== c.id))} />
                          <span style={{ color: '#555555', fontSize: '12px' }}>{c.name} ({c.columnIndexes.length} items)</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <input type="checkbox" checked={binaryOn} onChange={(e) => setBinaryOn(e.target.checked)} />
                  <span style={{ color: '#555555', fontSize: '12px' }}>Also run point-biserial / phi (a two-group variable with your other variables)</span>
                  </label>
                  {binaryOn && (
                  <div style={{ marginLeft: '4px' }}>
                  <p style={{ color: '#333333', fontSize: '12px', fontWeight: 600, margin: '4px 0 6px 0' }}>Two-group variables (tick one or more):</p>
                  {groupEligibleConstructs.map((c: any) => (
                    <label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <input type="checkbox" checked={binaryVarIds.includes(c.id)} onChange={(e) => setBinaryVarIds(e.target.checked ? [...binaryVarIds, c.id] : binaryVarIds.filter((x) => x !== c.id))} />
                      <span style={{ color: '#555555', fontSize: '12px' }}>{c.name} ({c.distinctValues.join(' vs ')})</span>
                    </label>
                  ))}
                  <p style={{ color: '#777777', fontSize: '11px', margin: '0' }}>The first group found in your data is coded 0 and the second is coded 1. The results table states which group is coded 1. A positive r means the group coded 1 scores higher.</p>
                  </div>
                  )}
                  </div>
                  </div>
                  )}

                  {type === 'regression' && isSelected && avail.available && (
              <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '10px 12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 600, margin: '0 0 6px' }}>Tick the independent and dependent variables you want. Each dependent variable is run as its own regression (up to 5 runs in total). Leave both empty to use your earlier setup.</p>
<div style={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E5E5', borderRadius: '6px', padding: '8px 10px', margin: '0 0 8px 0' }}>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 4px 0' }}>How to choose</p>
<p style={{ color: '#333333', fontSize: '12px', margin: '0 0 4px 0' }}><strong>Independent:</strong> what you think influences something. Example: Study Hours.</p>
<p style={{ color: '#333333', fontSize: '12px', margin: '0 0 4px 0' }}><strong>Dependent:</strong> what you think is affected. Example: Exam Score.</p>
<p style={{ color: '#333333', fontSize: '12px', margin: '0 0 4px 0' }}>Not sure? Ask yourself: what do I think changes what? The thing that changes is the dependent one.</p>
<p style={{ color: '#333333', fontSize: '12px', margin: 0 }}>Each variable listed here is a construct: a topic you measured with several questions, for example Job Satisfaction.</p>
</div>
<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
<div>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px' }}>Independent variables</p>
{[...ivConstructs, ...dvConstructs].map((c) => (
<label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={regIvIds.includes(c.id)} onChange={(e) => setRegIvIds(e.target.checked ? [...regIvIds, c.id] : regIvIds.filter((x) => x !== c.id))} />
<span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
</label>
))}
</div>
<div>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px' }}>Dependent variables</p>
{[...ivConstructs, ...dvConstructs].map((c) => (
<label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={regDvIds.includes(c.id)} onChange={(e) => setRegDvIds(e.target.checked ? [...regDvIds, c.id] : regDvIds.filter((x) => x !== c.id))} />
<span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
</label>
))}
</div>
</div>
{(regDvIds.length > 0 || regIvIds.length > 0) && !regReady && (<p style={{ color: '#777777', fontSize: '11px', margin: '4px 0 0 0' }}>Tick at least one independent and one dependent variable (a variable cannot be both in the same run), or your earlier setup will be used.</p>)}
{Math.max(regDvIds.length - 1, 0) + regRuns.length > 4 && (<p style={{ color: '#777777', fontSize: '11px', margin: '4px 0 0 0' }}>A maximum of 5 regression runs is calculated, so the extra runs are skipped.</p>)}
<div style={{ marginTop: '12px' }} onClick={(e) => e.stopPropagation()}>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px 0' }}>More regression runs (optional, up to 5 in total)</p>
<p style={{ color: '#333333', fontSize: '12px', margin: '0 0 6px 0' }}>Each extra run has its own dependent variable. For best results, a variable should be either dependent or independent within one run.</p>
{regRuns.map((run, ri) => (
<div key={ri} style={{ border: '1px solid #E5E5E5', borderRadius: '6px', padding: '8px 10px', marginBottom: '8px' }}>
<p style={{ color: '#333333', fontSize: '12px', fontWeight: 700, margin: '0 0 6px 0' }}>Run {ri + 2}</p>
<select value={run.dvId} onChange={(e) => setRegRuns(regRuns.map((r, j) => (j === ri ? { ...r, dvId: e.target.value } : r)))} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '8px' }}>
<option value="">Select dependent variable...</option>
{[...ivConstructs, ...dvConstructs].map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
</select>
<label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={run.same} onChange={(e) => setRegRuns(regRuns.map((r, j) => (j === ri ? { ...r, same: e.target.checked } : r)))} />
<span style={{ color: '#555555', fontSize: '12px' }}>Use the same independent variables as Run 1</span>
</label>
{!run.same && [...ivConstructs, ...dvConstructs].filter((c) => c.id !== run.dvId).map((c) => (
<label key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
<input type="checkbox" checked={run.ivIds.includes(c.id)} onChange={(e) => setRegRuns(regRuns.map((r, j) => (j === ri ? { ...r, ivIds: e.target.checked ? [...r.ivIds, c.id] : r.ivIds.filter((x) => x !== c.id) } : r)))} />
<span style={{ color: '#555555', fontSize: '12px' }}>{c.name}</span>
</label>
))}
{(!run.dvId || (!run.same && run.ivIds.length === 0)) && (<p style={{ color: '#B00020' }}>Choose the dependent variable and at least one independent variable, or this run will be skipped.</p>)}
{run.dvId !== '' && run.dvId === regDvIds[0] && (run.same || (run.ivIds.length === regIvIds.length && run.ivIds.every((x) => regIvIds.includes(x)))) && (<p style={{ color: '#B00020' }}>This run is the same as Run 1. Choose a different variable.</p>)}
<button type="button" onClick={() => setRegRuns(regRuns.filter((_, j) => j !== ri))} style={{ marginTop: '6px', fontSize: '12px', background: 'none', border: 'none', color: '#B00B00', cursor: 'pointer', padding: 0 }}>Remove this run</button>
</div>
))}
{Math.max(regDvIds.length - 1, 0) + regRuns.length < 4 && (
<button type="button" onClick={() => setRegRuns([...regRuns, { dvId: '', ivIds: [], same: false }])} style={{ fontSize: '12px', padding: '6px 10px', borderRadius: '6px', border: '1px solid #D4AF37', background: '#FFFFFF', color: '#333333', cursor: 'pointer' }}>+ Add another regression run</button>
)}
</div>

</div>
)}

{type === 'ttest' && isSelected && avail.available && (
              <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  Grouping variable (must have exactly 2 groups)
                </label>
                <select
                  value={ttestGroupId}
                  onChange={(e) => { setTtestGroupId(e.target.value); if (ttestOutcomeId === e.target.value) setTtestOutcomeId('') }}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}
                >
                  <option value="">Select a grouping variable...</option>
                  {groupEligibleConstructs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(' vs ')})</option>
                  ))}
                </select>

                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  Outcome variable (what you're comparing)
                </label>
                <select
                  value={ttestOutcomeId}
                  onChange={(e) => setTtestOutcomeId(e.target.value)}
                  disabled={!ttestGroupId}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}
                >
                  <option value="">Select an outcome variable...</option>
                  {outcomeEligibleConstructs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>

                {ttestGroupId && ttestOutcomeId && (
                  <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>
                    We'll compare {outcomeEligibleConstructs.find((c) => c.id === ttestOutcomeId)?.name} between the two groups of {groupEligibleConstructs.find((c) => c.id === ttestGroupId)?.name}.
                  </p>
                )}
              {renderExtraRuns('ttest')}
            </div>
            )}

            {type === 'anova' && isSelected && avail.available && (
              <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  Grouping variable (must have 3 or more groups)
                </label>
                <select
                  value={anovaGroupId}
                  onChange={(e) => { setAnovaGroupId(e.target.value); if (anovaOutcomeId === e.target.value) setAnovaOutcomeId('') }}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}
                >
                  <option value="">Select a grouping variable...</option>
                  {groupEligibleConstructsAnova.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>
                  ))}
                </select>

                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  Outcome variable (what you're comparing)
                </label>
                <select
                  value={anovaOutcomeId}
                  onChange={(e) => setAnovaOutcomeId(e.target.value)}
                  disabled={!anovaGroupId}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}
                >
                  <option value="">Select an outcome variable...</option>
                  {outcomeEligibleConstructsAnova.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>

                {anovaGroupId && anovaOutcomeId && (
                  <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>
                    We'll compare {outcomeEligibleConstructsAnova.find((c) => c.id === anovaOutcomeId)?.name} across the groups of {groupEligibleConstructsAnova.find((c) => c.id === anovaGroupId)?.name}.
                  </p>
                )}
              {renderExtraRuns('anova')}
            </div>
            )}

            {type === 'chisquare' && isSelected && avail.available && (
              <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  First variable
                </label>
                <select
                  value={chisquareRowId}
                  onChange={(e) => { setChisquareRowId(e.target.value); if (chisquareColId === e.target.value) setChisquareColId('') }}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}
                >
                  <option value="">Select a variable...</option>
                  {chisquareEligibleConstructs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>
                  ))}
                </select>

                <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>
                  Second variable
                </label>
                <select
                  value={chisquareColId}
                  onChange={(e) => setChisquareColId(e.target.value)}
                  disabled={!chisquareRowId}
                  style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}
                >
                  <option value="">Select a variable...</option>
                  {chisquareColEligibleConstructs.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>
                  ))}
                </select>

              </div>
            )}
          {type === 'paired' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>First measurement (e.g., Pre-Test Score)</label>
              <select value={pairedGroup1Id} onChange={(e) => { setPairedGroup1Id(e.target.value); if (pairedGroup2Id === e.target.value) setPairedGroup2Id('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Second measurement (e.g., Post-Test Score)</label>
              <select value={pairedGroup2Id} onChange={(e) => setPairedGroup2Id(e.target.value)} disabled={!pairedGroup1Id} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.filter((c) => c.id !== pairedGroup1Id).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {pairedGroup1Id && pairedGroup2Id && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will compare {numericEligibleConstructs.find((c) => c.id === pairedGroup1Id)?.name} against {numericEligibleConstructs.find((c) => c.id === pairedGroup2Id)?.name} for the same people.</p>
              )}
            </div>
          )}

          {type === 'mannwhitney' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Grouping variable (must have exactly 2 groups)</label>
              <select value={mannwhitneyGroupId} onChange={(e) => { setMannwhitneyGroupId(e.target.value); if (mannwhitneyOutcomeId === e.target.value) setMannwhitneyOutcomeId('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a grouping variable...</option>
                {groupEligibleConstructs.map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(' vs ')})</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Outcome variable (what you are comparing)</label>
              <select value={mannwhitneyOutcomeId} onChange={(e) => setMannwhitneyOutcomeId(e.target.value)} disabled={!mannwhitneyGroupId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select an outcome variable...</option>
                {constructs.filter((c) => c.id !== mannwhitneyGroupId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {mannwhitneyGroupId && mannwhitneyOutcomeId && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will compare {constructs.find((c) => c.id === mannwhitneyOutcomeId)?.name} between the two groups of {groupEligibleConstructs.find((c) => c.id === mannwhitneyGroupId)?.name}.</p>
              )}
            {renderExtraRuns('mannwhitney')}
            </div>
          )}
          {type === 'wilcoxon' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>First measurement (e.g., Pre-Test Score)</label>
              <select value={wilcoxonGroup1Id} onChange={(e) => { setWilcoxonGroup1Id(e.target.value); if (wilcoxonGroup2Id === e.target.value) setWilcoxonGroup2Id('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Second measurement (e.g., Post-Test Score)</label>
              <select value={wilcoxonGroup2Id} onChange={(e) => setWilcoxonGroup2Id(e.target.value)} disabled={!wilcoxonGroup1Id} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.filter((c) => c.id !== wilcoxonGroup1Id).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {wilcoxonGroup1Id && wilcoxonGroup2Id && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will compare {numericEligibleConstructs.find((c) => c.id === wilcoxonGroup1Id)?.name} against {numericEligibleConstructs.find((c) => c.id === wilcoxonGroup2Id)?.name} for the same people (non-parametric).</p>
              )}
            </div>
          )}

          {type === 'kruskalwallis' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Grouping variable (must have 3 or more groups)</label>
              <select value={kruskalGroupId} onChange={(e) => { setKruskalGroupId(e.target.value); if (kruskalOutcomeId === e.target.value) setKruskalOutcomeId('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a grouping variable...</option>
                {groupEligibleConstructsAnova.map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Outcome variable (what you are comparing)</label>
              <select value={kruskalOutcomeId} onChange={(e) => setKruskalOutcomeId(e.target.value)} disabled={!kruskalGroupId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select an outcome variable...</option>
                {constructs.filter((c) => c.id !== kruskalGroupId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {kruskalGroupId && kruskalOutcomeId && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will compare {constructs.find((c) => c.id === kruskalOutcomeId)?.name} across the groups of {groupEligibleConstructsAnova.find((c) => c.id === kruskalGroupId)?.name}.</p>
              )}
            {renderExtraRuns('kruskalwallis')}
            </div>
          )}
          {type === 'twowayanova' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>First grouping variable (e.g., Gender)</label>
              <select value={twowayFactorAId} onChange={(e) => { setTwowayFactorAId(e.target.value); if (twowayFactorBId === e.target.value) setTwowayFactorBId(''); if (twowayOutcomeId === e.target.value) setTwowayOutcomeId('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a grouping variable...</option>
                {[...groupEligibleConstructs, ...groupEligibleConstructsAnova].map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Second grouping variable (e.g., Year Level)</label>
              <select value={twowayFactorBId} onChange={(e) => { setTwowayFactorBId(e.target.value); if (twowayOutcomeId === e.target.value) setTwowayOutcomeId('') }} disabled={!twowayFactorAId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a grouping variable...</option>
                {[...groupEligibleConstructs, ...groupEligibleConstructsAnova].filter((c) => c.id !== twowayFactorAId).map((c) => (<option key={c.id} value={c.id}>{c.name} ({c.distinctValues.join(', ')})</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Outcome variable (what you are measuring)</label>
              <select value={twowayOutcomeId} onChange={(e) => setTwowayOutcomeId(e.target.value)} disabled={!twowayFactorBId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select an outcome variable...</option>
                {constructs.filter((c) => c.id !== twowayFactorAId && c.id !== twowayFactorBId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {twowayFactorAId && twowayFactorBId && twowayOutcomeId && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will test how {constructs.find((c) => c.id === twowayOutcomeId)?.name} is affected by {[...groupEligibleConstructs, ...groupEligibleConstructsAnova].find((c) => c.id === twowayFactorAId)?.name} AND {[...groupEligibleConstructs, ...groupEligibleConstructsAnova].find((c) => c.id === twowayFactorBId)?.name}, together.</p>
              )}
            </div>
          )}

          {type === 'mediation' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Main cause (Predictor)</label>
              <select value={mediationPredictorId} onChange={(e) => { setMediationPredictorId(e.target.value); if (mediationMediatorId === e.target.value) setMediationMediatorId(''); if (mediationOutcomeId === e.target.value) setMediationOutcomeId('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {roleEligibleConstructs.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>In-between variable (Mediator) - carries the effect</label>
              <select value={mediationMediatorId} onChange={(e) => { setMediationMediatorId(e.target.value); if (mediationOutcomeId === e.target.value) setMediationOutcomeId('') }} disabled={!mediationPredictorId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.filter((c) => c.id !== mediationPredictorId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Final outcome</label>
              <select value={mediationOutcomeId} onChange={(e) => setMediationOutcomeId(e.target.value)} disabled={!mediationMediatorId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.filter((c) => c.id !== mediationPredictorId && c.id !== mediationMediatorId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {mediationPredictorId && mediationMediatorId && mediationOutcomeId && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will test whether {numericEligibleConstructs.find((c) => c.id === mediationPredictorId)?.name} affects {numericEligibleConstructs.find((c) => c.id === mediationOutcomeId)?.name} THROUGH {numericEligibleConstructs.find((c) => c.id === mediationMediatorId)?.name}.</p>
              )}
            </div>
          )}

          {type === 'moderation' && isSelected && avail.available && (
            <div style={{ backgroundColor: '#F9F9F9', borderRadius: '10px', padding: '12px', marginTop: '10px' }} onClick={(e) => e.stopPropagation()}>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Main cause (Predictor)</label>
              <select value={moderationPredictorId} onChange={(e) => { setModerationPredictorId(e.target.value); if (moderationModeratorId === e.target.value) setModerationModeratorId(''); if (moderationOutcomeId === e.target.value) setModerationOutcomeId('') }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {roleEligibleConstructs.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Variable that changes the relationship (Moderator)</label>
              <select value={moderationModeratorId} onChange={(e) => { setModerationModeratorId(e.target.value); if (moderationOutcomeId === e.target.value) setModerationOutcomeId('') }} disabled={!moderationPredictorId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333', marginBottom: '10px' }}>
                <option value="">Select a variable...</option>
                {roleEligibleConstructs.filter((c) => c.id !== moderationPredictorId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {demographicEligibleConstructs.some((c: any) => c.id === moderationModeratorId) && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#555555', fontSize: '12px', marginBottom: '10px' }}><input type="checkbox" checked={moderatorOrdered} onChange={(e) => setModeratorOrdered(e.target.checked)} /> Treat this variable as an ordered scale (e.g. Level of Study, Age group)</label>
            )}
            <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Final outcome</label>
              <select value={moderationOutcomeId} onChange={(e) => setModerationOutcomeId(e.target.value)} disabled={!moderationModeratorId} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #EEEEEE', fontSize: '12px', color: '#333333' }}>
                <option value="">Select a variable...</option>
                {numericEligibleConstructs.filter((c) => c.id !== moderationPredictorId && c.id !== moderationModeratorId).map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
              </select>
              {/* PHASE7E: two optional extra runs of the moderation analysis */}
              {[0, 1].map((ri) => (
                <div key={'modextra' + ri} style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px dashed #CCCCCC' }}>
                  <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Run {ri + 2} (optional): Predictor</label>
                  <select value={modExtra[ri].p} onChange={(e: any) => { const v = e.target.value; setModExtra((prev) => prev.map((r, i) => (i === ri ? { ...r, p: v } : r))) }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #CCCCCC', marginBottom: '8px' }}>
                    <option value="">Select a variable...</option>
                    {roleEligibleConstructs.map((c: any) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                  </select>
                  <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Run {ri + 2} (optional): Moderator</label>
                  <select value={modExtra[ri].m} onChange={(e: any) => { const v = e.target.value; setModExtra((prev) => prev.map((r, i) => (i === ri ? { ...r, m: v } : r))) }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #CCCCCC', marginBottom: '8px' }}>
                    <option value="">Select a variable...</option>
                    {roleEligibleConstructs.filter((c: any) => c.id !== modExtra[ri].p).map((c: any) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                  </select>
                  {demographicEligibleConstructs.some((c: any) => c.id === modExtra[ri].m) && (
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#555555', fontSize: '12px', marginBottom: '10px' }}><input type="checkbox" checked={!!modExtra[ri].c} onChange={(e) => setModExtra((prev) => prev.map((r, i) => (i === ri ? { ...r, c: e.target.checked } : r)))} /> Treat this variable as an ordered scale (e.g. Level of Study, Age group)</label>
              )}
              <label style={{ color: '#333333', fontSize: '12px', fontWeight: 600, marginBottom: '6px', display: 'block' }}>Run {ri + 2} (optional): Outcome</label>
                  <select value={modExtra[ri].o} onChange={(e: any) => { const v = e.target.value; setModExtra((prev) => prev.map((r, i) => (i === ri ? { ...r, o: v } : r))) }} style={{ width: '100%', padding: '8px', borderRadius: '8px', border: '1px solid #CCCCCC', marginBottom: '8px' }}>
                    <option value="">Select a variable...</option>
                    {numericEligibleConstructs.filter((c: any) => c.id !== modExtra[ri].p && c.id !== modExtra[ri].m).map((c: any) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                  </select>
                </div>
              ))}
              {moderationPredictorId && moderationModeratorId && moderationOutcomeId && (
                <p style={{ color: '#777777', fontSize: '11px', marginTop: '8px', marginBottom: 0 }}>We will test whether the strength of the effect of {numericEligibleConstructs.find((c) => c.id === moderationPredictorId)?.name} on {numericEligibleConstructs.find((c) => c.id === moderationOutcomeId)?.name} changes depending on {numericEligibleConstructs.find((c) => c.id === moderationModeratorId)?.name}.</p>
              )}
            </div>
          )}
          </div>
        )
      })}

      {errorMsg && (
        <div style={{ backgroundColor: '#FDECEC', borderRadius: '12px', padding: '14px', marginBottom: '16px' }}>
          <p style={{ color: '#C0392B', fontSize: '13px', margin: 0 }}>{errorMsg}</p>
        </div>
      )}

      <button
        onClick={handleContinue}
        disabled={saving}
        style={{
          width: '100%',
          backgroundColor: '#D4AF37',
          color: '#333333',
          border: 'none',
          borderRadius: '10px',
          padding: '14px',
          fontSize: '14px',
          fontWeight: 700,
          cursor: 'pointer',
        }}
      >
        {saving ? 'Saving...' : 'Continue to Section Mapping'}
      </button>
    </div>
  )
}
