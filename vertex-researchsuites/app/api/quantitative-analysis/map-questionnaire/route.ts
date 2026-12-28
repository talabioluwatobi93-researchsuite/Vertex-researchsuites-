import { requireSessionAccess } from '@/lib/sessionAuth'
export const maxDuration = 60

import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { callQuestionnaireMapChain } from '@/lib/openrouter'
import { extractTextFromFileOrLink } from '@/lib/extractFileText'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SECRET_KEY!
)

export async function POST(req: NextRequest) {
  try {
    const { sessionId } = await req.json()
    const own1 = await requireSessionAccess(req, sessionId, 'quantitative_analysis_sessions')
    if (!own1.ok) return NextResponse.json({ error: own1.error }, { status: own1.status })
    if (!sessionId) {
      return NextResponse.json({ error: 'Missing sessionId' }, { status: 400 })
    }

    console.log("MAP-QUESTIONNAIRE ROUTE HIT, sessionId:", sessionId); const { data: session, error } = await supabase
      .from('quantitative_analysis_sessions')
      .select('*')
      .eq('id', sessionId)
      .single()

    if (error || !session) {
      return NextResponse.json({ error: 'Session not found.' }, { status: 404 })
    }

    console.log("SESSION FIELDS:", { file_path: session.questionnaire_file_path, link: session.questionnaire_link, column_headers_len: session.column_headers?.length }); if (!session.questionnaire_file_path && !session.questionnaire_link) {
      return NextResponse.json(
        { error: 'No questionnaire file or link found for this session.' },
        { status: 400 }
      )
    }

    if (!session.column_headers || !Array.isArray(session.column_headers)) {
      return NextResponse.json(
        { error: 'No spreadsheet column headers found for this session.' },
        { status: 400 }
      )
    }

    let questionnaireText: string
    try {
      questionnaireText = await extractTextFromFileOrLink(
        'quant-session-uploads',
        session.questionnaire_file_path,
        session.questionnaire_link
      )
    } catch (extractErr: any) {
      console.error('Questionnaire text extraction failed:', extractErr)
      return NextResponse.json({ mappingFailed: true, reason: 'extraction_failed' }, { status: 200 })
    }

    if (!questionnaireText || !questionnaireText.trim()) {
      return NextResponse.json({ mappingFailed: true, reason: 'empty_questionnaire' }, { status: 200 })
    }

    const columnHeaders: string[] = session.column_headers
    const sampleRows: any[][] = (() => { const seen = new Set<string>(); return (Array.isArray(session.raw_data) ? session.raw_data : []).filter((r: any[]) => { let fresh = false; r.forEach((v, i) => { const t = String(v ?? '').trim(); if (t.length < 30 && /^([0-9]{1,2}|[A-Za-z].*)$/.test(t) && !seen.has(i + ':' + t)) { seen.add(i + ':' + t); fresh = true } }); return fresh }).slice(0, 25) })()

    const prompt = `You are a research methodology assistant mapping a survey questionnaire to a raw data spreadsheet's columns.

SPREADSHEET COLUMN HEADERS (in order):
${JSON.stringify(columnHeaders)}

SAMPLE DATA ROWS (chosen to show the different answers, same column order, to see the raw coded values actually used):
${JSON.stringify(sampleRows)}

QUESTIONNAIRE TEXT (extracted from the uploaded document):
"""
${questionnaireText.slice(0, 15000)}
"""

TASK:
For each spreadsheet column header that corresponds to a questionnaire item (a demographic
field or a survey question), determine:
1. The full question text as written in the questionnaire.
2. A label for each distinct raw coded value seen in the sample rows for that column
   (e.g. if the column contains 1 and 2, and the questionnaire shows "1 = Male, 2 = Female",
   map "1" -> "Male", "2" -> "Female"). Use the exact raw value (as a string) as the key.

   IMPORTANT for Likert-scale / construct items: many questionnaires state the scale
   legend ONCE, above or below a whole block/table of items (e.g. "Scale: 1 = Strongly
   Disagree, 2 = Disagree, 3 = Neutral, 4 = Agree, 5 = Strongly Agree"), rather than
   repeating it next to every single item. When you see a shared scale legend like
   this covering multiple items, you MUST apply that same valueLabels mapping to
   EVERY column/item in that group - do not leave valueLabels empty just because the
   legend wasn't repeated next to that specific item. If different items in the same
   construct genuinely use different scales (e.g. some reverse-worded items relabeled,
   or a different range), map each one individually according to whichever legend
   actually applies to it. Every Likert/construct column should end up with a
   populated valueLabels object one way or another - either from its own explicit
   legend or from the shared group legend that covers it.
3. Whether the item appears to be reverse-worded (i.e. negatively phrased relative to the
   construct it measures, such that a high raw score means a low level of the construct).
   Set "reverseWorded": true only if you are confident; otherwise false.
4. Whether this item is a demographic / respondent-profile question (e.g. age, gender,
    education, income, occupation, location, marital status) as opposed to a construct or
    survey item measuring an attitude, behavior, or belief. Set "role" to exactly
    "Demographic" or "Construct".

Only include columns you can confidently match to a questionnaire item. Skip columns you
cannot match (e.g. auto-generated IDs, timestamps) — do not guess.

Respond with ONLY valid JSON, no markdown fences, no preamble, in exactly this shape:
{
  "mappings": {
    "<column_header>": {
      "questionText": "<full question text>",
      "valueLabels": { "<raw value as string>": "<label>", ... },
      "reverseWorded": false,
        "role": "Demographic"
    }
  }
}`

    let chainResult
    try {
      chainResult = await callQuestionnaireMapChain(prompt)
    } catch (chainErr: any) {
      console.error('Questionnaire mapping chain failed on both models:', chainErr)
      return NextResponse.json({ mappingFailed: true, reason: 'ai_unavailable' }, { status: 200 })
    }

    let parsed: any
    try {
      const cleaned = chainResult.content.replace(/```json|```/g, '').trim()
      parsed = JSON.parse(cleaned)
    } catch (parseErr: any) {
      console.error('Failed to parse questionnaire mapping JSON:', parseErr, chainResult.content)
      return NextResponse.json({ mappingFailed: true, reason: 'parse_failed' }, { status: 200 })
    }

    console.log("PARSED MAPPINGS:", JSON.stringify(parsed.mappings)); if (!parsed || typeof parsed.mappings !== 'object') {
      return NextResponse.json({ mappingFailed: true, reason: 'invalid_shape' }, { status: 200 })
    }

    const { error: updateError } = await supabase
      .from('quantitative_analysis_sessions')
      .update({
        questionnaire_mapping: parsed.mappings,
        questionnaire_mapping_confirmed: false,
      })
      .eq('id', sessionId)

    if (updateError) {
      console.error('Failed to save questionnaire mapping:', updateError)
      return NextResponse.json({ error: 'Failed to save mapping.' }, { status: 500 })
    }

    return NextResponse.json({
      mappings: parsed.mappings,
      providerUsed: chainResult.providerUsed,
    })
  } catch (err: any) {
    console.error('Unexpected error in map-questionnaire route:', err)
    return NextResponse.json({ error: err.message || 'Mapping failed.' }, { status: 500 })
  }
}
