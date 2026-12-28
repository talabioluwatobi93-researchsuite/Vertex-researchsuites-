import { requireSessionAccess } from '@/lib/sessionAuth'
import { createClient } from '@supabase/supabase-js'
import { callQuantRecommendChain } from '@/lib/openrouter'

export const maxDuration = 60

export async function POST(req: Request) {
  try {
    const { sessionId, confirm } = await req.json()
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
    const key = JSON.stringify([lines, list.map((c) => c.id)])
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
intent is "relationship" (are two variables related or associated), "effect" (does one or more variables affect, influence or predict another) or "other" (group differences, levels, anything else).

VARIABLES:
${info}

ITEMS:
${lines.map((x, i) => i + 1 + '. ' + x).join('\n')}

Reply with ONLY JSON: {"items":[{"n":1,"intent":"relationship","predictorIds":["id"],"outcomeId":"id"}]}`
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
        return { n: i + 1, text, test, predictorIds: p, outcomeId: o, predictors: p.map(name).join(' and '), outcome: name(o) || '', confirmed: false }
      })
      saved = { key, items }
      await table().update({ research_framework: { ...fw, suggestions: saved } }).eq('id', sessionId)
    }

    if (confirm) {
      saved.items = saved.items.map((x: any) => (x.n === confirm ? { ...x, confirmed: true } : x))
      await table().update({ research_framework: { ...fw, suggestions: saved } }).eq('id', sessionId)
    }
    return Response.json({ items: saved.items })
  } catch (e: any) {
    console.error('match-questions error:', e)
    return Response.json({ error: 'Could not suggest. Please choose below.' }, { status: 500 })
  }
}
