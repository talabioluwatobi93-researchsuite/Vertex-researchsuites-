// Checks AI-written interpretations against the numbers in their own table.
// Reads table numbers only. Stores nothing, logs no data.
import { factsForTable } from '@/lib/quantFacts'

export type Problem = { title: string; problems: string[] }

type Tok = { raw: string; value: number; decimals: number; prefix: string; next: string }

const THRESHOLDS = [0.001, 0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.35, 0.5, 0.8]
const SKIP_KEYS = ['table_title', 'title', 'name', 'test_type', 'why_appropriate', 'rationale']

const PLACEHOLDERS: [RegExp, string][] = [
  [/\bX\b/, 'placeholder "X"'],
  [/\?/, 'question mark placeholder'],
  [/_{2,}/, 'blank-line placeholder'],
  [/\[[^\]\d]*\]/, 'bracket placeholder'],
  [/\b(TBD|TODO|N\/A|NaN|undefined|null|Infinity)\b/, 'placeholder word'],
  [/\{[^}]*\}/, 'unfilled template'],
]

const VAGUE = /\b(a|the|some) key (statistic|figure|metric|value)\b|\b(a|the) relevant statistic\b/i
const P_ZERO = /\bp\s*=\s*(?:0|0?\.0+)(?!\d|\.\d)|p[-\s]?values?\s+of\s+(?:0|0?\.0+)(?!\d|\.\d)/i

function tokens(text: string): Tok[] {
  const out: Tok[] = []
  const re = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const raw = m[0]
    const idx = m.index
    const before = idx > 0 ? text.charAt(idx - 1) : ''
    if (/[A-Za-z_]/.test(before)) continue
    const clean = raw.replace(/,/g, '')
    const value = Number(clean)
    if (!isFinite(value)) continue
    const dot = clean.indexOf('.')
    out.push({
      raw,
      value,
      decimals: dot < 0 ? 0 : clean.length - dot - 1,
      prefix: text.slice(Math.max(0, idx - 14), idx),
      next: text.charAt(idx + raw.length),
    })
  }
  return out
}

function stripNoise(t: string): string {
  return t
    .replace(/\b(Tables?|Figures?|Hypothes[ie]s|Research Questions?|Objectives?|Items?|Questions?|Points?|Models?|Steps?|Runs?|Phase|Section|Chapter|Appendix)\s+\d+(\s*(?:,|and|&|-|to)\s*\d+)*/gi, ' ')
    .replace(/\([^()]*[A-Za-z]{3,}[^()]*\b(?:19|20)\d{2}[a-z]?[^()]*\)/g, ' ')
}

function walk(v: any, out: number[], depth: number) {
  if (v == null || depth > 6) return
  if (typeof v === 'number') {
    if (isFinite(v)) out.push(Math.abs(v))
    return
  }
  if (typeof v === 'string') {
    tokens(v).forEach((t) => out.push(t.value))
    return
  }
  if (Array.isArray(v)) {
    v.forEach((x) => walk(x, out, depth + 1))
    return
  }
  if (typeof v === 'object') {
    Object.keys(v).forEach((k) => {
      if (SKIP_KEYS.indexOf(k) < 0) walk(v[k], out, depth + 1)
    })
  }
}

function collectAllowed(table: any): number[] {
  const out: number[] = []
  walk(table, out, 0)
  try {
    factsForTable(table).forEach((s: string) => tokens(String(s)).forEach((t) => out.push(t.value)))
  } catch (e) {
    // facts are optional
  }
  return out
}

function ignorable(t: Tok): boolean {
  const pre = t.prefix.replace(/\s+$/, '')
  const afterEq = /=$/.test(pre)
  if (afterEq) return false
  if (t.decimals === 0 && t.value <= 10 && t.next !== '%') return true
  if (t.value === 100 && t.next === '%') return true
  if (t.decimals >= 1 && THRESHOLDS.some((x) => Math.abs(x - t.value) < 1e-9)) return true
  return false
}

function isAllowed(t: Tok, allowed: number[]): boolean {
  for (let i = 0; i < allowed.length; i++) {
    const a = allowed[i]
    if (t.decimals === 0) {
      if (Math.abs(a - t.value) < 1e-9) return true
    } else if (Math.abs(a - t.value) <= 0.5 * Math.pow(10, -t.decimals) + 1e-9) {
      return true
    }
  }
  return false
}

export function checkInterpretation(text: any, table: any): string[] {
  const problems: string[] = []
  const t = String(text == null ? '' : text).trim()
  if (!t) return ['empty interpretation']
  PLACEHOLDERS.forEach((p) => {
    if (p[0].test(t)) problems.push(p[1])
  })
  if (VAGUE.test(t)) problems.push('vague wording with no number ("a key statistic")')
  if (P_ZERO.test(t)) problems.push('p written as 0')
  const allowed = collectAllowed(table)
  const toks = tokens(stripNoise(t))
  let matched = 0
  const bad: string[] = []
  toks.forEach((tok) => {
    if (ignorable(tok)) return
    if (isAllowed(tok, allowed)) matched++
    else if (bad.indexOf(tok.raw) < 0) bad.push(tok.raw)
  })
  if (bad.length) problems.push('number(s) not found in this table: ' + bad.slice(0, 6).join(', '))
  if (allowed.length > 0 && matched === 0) problems.push('does not state any number from the table')
  return problems
}

export function fixFormat(text: any): string {
  let s = String(text == null ? '' : text)
  s = s.replace(/\b(p|r|R²|R2|Adj\.? R²|Adjusted R²)(\s*[=<>]\s*)(-?)0\.(\d)/g, '$1$2$3.$4')
  const seen: Record<string, boolean> = {}
  const lines = s.split('\n').map((line) => {
    const parts = line.replace(/([.!?])\s+(?=[A-Z(])/g, '$1\u0001').split('\u0001')
    const kept = parts.filter((p) => {
      const k = p.toLowerCase().replace(/\s+/g, ' ').trim()
      if (k.length < 25) return true
      if (seen[k]) return false
      seen[k] = true
      return true
    })
    return kept.join(' ')
  })
  return lines.join('\n')
}

export function normTitle(s: any): string {
  return String(s || '').toLowerCase().replace(/\s*\(run\s*\d+\)\s*$/i, '').replace(/\s+/g, ' ').trim()
}

export function titleOf(t: any): string {
  return String((t && (t.table_title || t.title || t.name)) || '')
}

export function fallbackInterpretation(table: any): string {
  let facts: string[] = []
  try {
    facts = factsForTable(table)
  } catch (e) {
    facts = []
  }
  if (!facts.length) return 'This table reports the results shown in the table; see the table for the exact values.'
  const body = facts
    .slice(0, 6)
    .map((f) => String(f).replace(/\s+$/, '').replace(/[.;:]+$/, '') + '.')
    .join(' ')
  return fixFormat('The results in this table are summarised directly from the table values. ' + body)
}

function requiredNumberProblems(text: any, table: any): string[] {
  const out: string[] = []
  try {
    const t = String(text == null ? '' : text)
    const hs: string[] = Array.isArray(table && table.headers)
      ? table.headers.map((h: any) => String(h == null ? '' : h).trim().toLowerCase())
      : []
    const has = (x: string) => hs.indexOf(x) >= 0
    const hasP = /\bp\s*(=|<|>|≤|≥)|p-?\s?value/i.test(t)
    if (has('t') && has('df') && has('p')) {
      if (!/\bt\s*(\(\s*\d+(\.\d+)?\s*\))?\s*=\s*[-−–]?\s*\.?\d/i.test(t)) out.push('paired t-test: must state the t value, for example t(24) = 2.31')
      if (!/\bt\s*\(\s*\d|\bdf\s*=|degrees of freedom/i.test(t)) out.push('paired t-test: must state the degrees of freedom')
      if (!hasP) out.push('paired t-test: must state the p value')
    } else if (has('w') && has('z') && has('p')) {
      if (!/\bz\s*=\s*[-−–]?\s*\.?\d/i.test(t)) out.push('Wilcoxon: must state the Z value, for example Z = -2.10')
      if (!hasP) out.push('Wilcoxon: must state the p value')
    }
  } catch (e) {}
  return out
}

export function checkBatch(
  tables: any[],
  interps: Record<string, string>
): { failed: Problem[]; cleaned: Record<string, string> } {
  const cleaned: Record<string, string> = {}
  const failed: Problem[] = []
  const byNorm: Record<string, string> = {}
  const used: Record<string, boolean> = {}
  Object.keys(interps || {}).forEach((k) => {
    byNorm[normTitle(k)] = k
  })
  ;(Array.isArray(tables) ? tables : []).forEach((tb) => {
    const title = titleOf(tb)
    const key = byNorm[normTitle(title)]
    if (key === undefined) {
      failed.push({ title, problems: ['no interpretation was returned for this table'] })
      return
    }
    used[key] = true
    const fixed = fixFormat(interps[key])
    const problems = checkInterpretation(fixed, tb).concat(requiredNumberProblems(fixed, tb))
    if (problems.length) failed.push({ title, problems })
    else cleaned[title] = fixed
  })
  Object.keys(interps || {}).forEach((k) => {
    if (!used[k]) cleaned[k] = interps[k]
  })
  return { failed, cleaned }
}
