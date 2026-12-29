import { requireSessionAccess } from '@/lib/sessionAuth'
import { createClient } from '@supabase/supabase-js'
import { callQuantRecommendChain } from '@/lib/openrouter'

export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const { sessionId, confirm, test: picked } = await req.json()
    const own: any = await requireSessionAccess(req as any, sessionId, 'quantitative_analysis_sessions')
    if (!own.ok) return Response.json({ error: own.error }, { status: own.status })
    const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!)
    const table = () => db.from('quantitative_analysis_sessions')
    const { data: s } = await table().select('*').eq('id', sessionId).single()
    if (!s) return Response.json({ error: 'Session not found' }, { status: 404 })

    const fw: any = s.research_framework || {}
    const lines = [fw.researchQuestions, fw.hypotheses]
      .flatMap((x: any): any[] => (Array.isArray(x) ? x : String(x || '').split('\n'))).map((x: any) => String(x?.text ?? x))
      .map((x) => x.trim()).filter((x) => x.length > 8).slice(0, 12)
    const list: any[] = (s.constructs || []).filter((c: any) => c.role === 'IV' || c.role === 'DV')
    const groups: any[] = (s.constructs || []).filter((c: any) => c.columnIndexes?.length === 1)
    const key = JSON.stringify(['v5', (s.constructs || []).map((c: any) => c.id + c.role), lines, list.map((c) => c.id), groups.map((c) => c.id)])
    let saved = fw.suggestions?.key === key ? fw.suggestions : null

    if (!saved) {
      if (!lines.length) return Response.json({ items: [] })
      const info = list.map((c) => {
        const qs = (c.columnIndexes || []).slice(0, 5)
          .map((i: number) => s.questionnaire_mapping?.[s.column_headers?.[i]]?.questionText)
          .filter(Boolean).join(' | ')
        return c.id + ' = ' + c.name + (qs ? ' (' + qs + ')' : '')
      }).join('\n')
      const prompt = `Match each numbered research question or hypothesis to the variables it is about. Use only the variable ids listed. Never guess: if unsure, use intent "other".
intent is "relationship" (are two variables related or associated), "effect" (does one or more variables affect, influence or predict another) or "difference" (does an outcome differ between groups, e.g. gender or age: give groupId from GROUP VARIABLES and outcomeId from VARIABLES) "mediation" or "moderation" (only if the item clearly names a predictor, a mediator or moderator, and an outcome: give the mediator or moderator as midId) "association" (are two categorical variables, such as gender and department, associated: give both from GROUP VARIABLES as groupId and group2Id) "paired" (the same respondents compared on two measures, such as before and after: put the first in predictorIds and the second as outcomeId) or "twoway" (do two grouping variables, alone or together, make a difference in an outcome: groupId and group2Id from GROUP VARIABLES, outcomeId from VARIABLES) or "other" (levels, anything else).

VARIABLES:
${info}

OTHER VARIABLES (only for mediation or moderation):
${(s.constructs || []).filter((c: any) => c.role !== 'IV' && c.role !== 'DV').map((c: any) => c.id + ' = ' + c.name).join('\n')}

GROUP VARIABLES:
${groups.map((c) => c.id + ' = ' + c.name).join('\n')}

ITEMS:
${lines.map((x, i) => i + 1 + '. ' + x).join('\n')}

Reply with ONLY JSON: {"items":[{"n":1,"intent":"relationship","predictorIds":["id"],"groupId":"id","midId":"id","group2Id":"id","outcomeId":"id"}]}`
      const { content } = await callQuantRecommendChain(prompt)
      const parsed = JSON.parse(content.replace(/```json|```/g, '').trim())
      const name = (id: string) => list.find((c) => c.id === id)?.name
      const items = lines.map((text, i) => {
        const m = (parsed.items || []).find((x: any) => Number(x.n) === i + 1) || {}
        const o = name(m.outcomeId) ? m.outcomeId : ''
        const p: string[] = (Array.isArray(m.predictorIds) ? m.predictorIds : []).filter((id: string) => name(id) && id !== o)
        const test = !o || !p.length ? null
          : m.intent === 'effect' ? 'regression'
          : m.intent === 'relationship' && p.length === 1 ? 'correlation' : null
        if (m.intent === 'paired' && o && p.length === 1)
          return { n: i + 1, text, test: /wilcoxon/i.test(text) ? 'wilcoxon' : 'paired', predictorIds: p, outcomeId: o, predictors: name(p[0]), outcome: name(o), confirmed: false }
        const fa: any = groups.find((c) => c.id === m.groupId), fb: any = groups.find((c) => c.id === m.group2Id)
        if (m.intent === 'twoway' && fa && fb && fa.id !== fb.id && o && o !== fa.id && o !== fb.id)
          return { n: i + 1, text, test: 'twowayanova', predictorIds: [fa.id, fb.id], outcomeId: o, predictors: fa.name + ' and ' + fb.name, outcome: name(o), confirmed: false }
        const a: any = groups.find((c) => c.id === m.groupId), b: any = groups.find((c) => c.id === m.group2Id)
        if (m.intent === 'association' && a && b && a.id !== b.id)
          return { n: i + 1, text, test: 'chisquare', predictorIds: [a.id], outcomeId: b.id, predictors: a.name, outcome: b.name, confirmed: false }
        const mid: any = (s.constructs || []).find((c: any) => c.id === m.midId)
        if ((m.intent === 'mediation' || m.intent === 'moderation') && o && p.length === 1 && mid && mid.id !== p[0] && mid.id !== o)
          return { n: i + 1, text, test: m.intent, predictorIds: p, midId: mid.id, midName: mid.name, outcomeId: o, predictors: name(p[0]), outcome: name(o), confirmed: false }
        const g = m.intent === 'difference' ? groups.find((c) => c.id === m.groupId && c.id !== o) : null
        if (g && o) return { n: i + 1, text, test: 'difference', predictorIds: [g.id], outcomeId: o, predictors: g.name, outcome: name(o), confirmed: false }
        return { n: i + 1, text, test, predictorIds: p, outcomeId: o, predictors: p.map(name).join(' and '), outcome: name(o) || '', confirmed: false }
      })
      saved = { key, items }
      await table().update({ research_framework: { ...fw, suggestions: saved } }).eq('id', sessionId)
    }

    if (confirm) {
      saved.items = saved.items.map((x: any) => (x.n === confirm ? { ...x, confirmed: true, test: x.test === 'difference' && ['ttest', 'anova', 'mannwhitney', 'kruskalwallis'].includes(picked) ? picked : x.test } : x))
      await table().update({ research_framework: { ...fw, suggestions: saved } }).eq('id', sessionId)
    }
    return Response.json({ items: saved.items })
  } catch (e: any) {
    console.error('match-questions error:', e)
    return Response.json({ error: 'Could not suggest. Please choose below.' }, { status: 500 })
  }
}
