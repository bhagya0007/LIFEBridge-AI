// Precompiled multilingual patterns and pure token/location/gate extraction helpers.

export const types = [
  'flood',
  'collision',
  'missing',
  'relief',
  'offer',
  'medical',
  'other',
] as const
export type Kind = (typeof types)[number]

export const texts = ['scene', 'sender', 'gate', 'count', 'date', 'detail'] as const
export const lists = ['scenes', 'gates', 'counts', 'dates'] as const
export const flags = [
  'urgent',
  'correction',
  'children',
  'rising',
  'trapped',
  'blocked',
  'needsWater',
  'noInjuryReport',
  'uncertain',
  'stale',
  'statusChanged',
] as const

export type Fact = { id: number; kind: Kind } & Record<(typeof texts)[number], string> &
  Record<(typeof lists)[number], string[]> &
  Record<(typeof flags)[number], boolean>

export type InjuryClaim = {
  status: 'injured' | 'none'
  scopeType: 'gate' | 'place' | 'scene' | 'global'
  scopeValue: string
  count: string
}

export type SourceMeta = {
  id: number
  isMedia?: boolean
  scenes: string[]
  senders: string[]
  gates: string[]
  originalGate: string
  alternativeGate: string
  retractedGates: string[]
  gateAlternative: boolean
  counts: string[]
  trappedCounts: string[]
  safeCounts: string[]
  safeChildren: boolean
  trappedChildren: boolean
  injuryReported: boolean
  injuryClaims: InjuryClaim[]
  waterStoppedRising: boolean
  roadCleared: boolean
  trappedResolved: boolean
  isHistoricalOnly: boolean
  hasTextUpdateCue: boolean
  places: string[]
  temporalRefs: string[]
  negatedRising: boolean
  negatedTrapped: boolean
  negatedBlocked: boolean
  negatedFlood: boolean
}

export type ParsedMessage = {
  fact: Fact
  meta: SourceMeta
}

export const cities: Record<string, RegExp> = {
  Ghaziabad: /\bghaziabad\b|ग[़]?ा[जज़][़]?ियाबाद/i,
  Delhi: /\bdelhi\b|दिल्ली/i,
  Noida: /\bnoida\b|नोएडा/i,
  Mumbai: /\bmumbai\b|मुंबई/i,
  Gurugram: /\bgurugram\b|\bgurgaon\b|गुरुग्राम/i,
  Chennai: /\bchennai\b|चेन्नई/i,
  Lucknow: /\blucknow\b|लखनऊ/i,
  Patna: /\bpatna\b|पटना/i,
  Bengaluru: /\bbengaluru\b|\bbangalore\b|बेंगलुरु/i,
}

// Precompile global city matchers once instead of allocating per-clause inside hot loops.
const cityGlobalMatchers: ReadonlyArray<[string, RegExp]> = Object.entries(cities).map(
  ([city, re]) => [city, new RegExp(re.source, 'gi')],
)

const englishAndHindiNumbers: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  fifteen: '15',
  twenty: '20',
  एक: '1',
  दो: '2',
  तीन: '3',
  चार: '4',
  पाँच: '5',
  पांच: '5',
  छह: '6',
  सात: '7',
  आठ: '8',
  नौ: '9',
  दस: '10',
  ग्यारह: '11',
  बारह: '12',
  पंद्रह: '15',
  बीस: '20',
  ek: '1',
  teen: '3',
  char: '4',
  chaar: '4',
  paanch: '5',
  panch: '5',
  chhah: '6',
  che: '6',
  saat: '7',
  aath: '8',
  nau: '9',
  das: '10',
}

const placePatterns: ReadonlyArray<[RegExp, string]> = [
  [/school|स्कूल/i, 'School'],
  [/station road|स्टेशन रोड/i, 'Station Road'],
  [/शिविर|\bcamp\b/i, 'Camp'],
  [/\bbridge\b|पुल/i, 'Bridge'],
]

export const uncertaintyPattern =
  /\b(?:unsure|not sure|uncertain|unknown|maybe|possibly|might be|perhaps|could be|unconfirmed|either|confused|pata nahi|nahi pata|maloom nahi|shayad|confirm nahi)\b|पता नहीं|मालूम नहीं|शायद|अनिश्चित|पुष्टि नहीं|संभवतः|कन्फर्म नहीं/i

const ignoreNegationUncertaintyPattern =
  /\b(?:i |we )?(?:do not|don't|don’t) know[^,।.!?\n;]*|\b(?:not sure|unsure|pata nahi|nahi pata|maloom nahi|confirm nahi)\b|पता नहीं|मालूम नहीं|कन्फर्म नहीं/gi

const negationPattern =
  /\b(?:no|not|never|none|nobody|nothing|neither|nor|without|hardly|scarcely|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|hasn['’]t|haven['’]t|hadn['’]t|don['’]t|doesn['’]t|didn['’]t|won['’]t|can['’]t|couldn['’]t|nahi|nahin|nhi|koi nahi|koi nhi)\b|नहीं|नही|कोई नहीं|कोई भी नहीं/i

const cessationPattern =
  /\b(?:no longer|not anymore|anymore|stopped|ceased|reced(?:ed|ing)|subsided|subsiding|gone down|going down|dropped|cleared|clear now|open now|opened|passable|under control|ab nahi|ab nhi|ruk gaya|ruk gayi|tham gaya|kam ho raha|kam ho rahi|utar raha|uttar raha|khula hai|khul gaya|saaf hai)\b|अब नहीं|रुक गया|रुक गई|थमा|थम गया|कम हो रहा|कम हो रही|उतर रहा|उतर रही|खुला है|खुल गया|साफ़ है/i

const correctionPattern =
  /\b(?:correction|corrected|instead of|rather than|in place of|replac(?:ing|ed)|ki jagah|ke bajay|ke badle|mistake|wrong gate|actually|update)\b|सुधार|गलती से|की जगह|के बजाय|के बदले|सही गेट\s*(?:no\.?\s*)?\d+/i

export const secondSourceCuePattern =
  /\b(?:another message|second message|later message|other message|dusre message|doosre message)\b|दूसरे संदेश|दूसरा संदेश/i

const explicitDateSource = String.raw`\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b`

const explicitDateGlobalPattern = new RegExp(explicitDateSource, 'gi')

const historicalPatterns: ReadonlyArray<[RegExp, string]> = [
  [/\byesterday\b|बीते कल/i, 'yesterday'],
  [
    /\b(?:last week|last month|last year)\b|पिछले (?:हफ्ते|सप्ताह|महीने|साल)|\bpichhle (?:hafte|mahine|saal)\b/i,
    'past period',
  ],
  [
    /\b\d+\s+(?:days?|weeks?|months?|years?)\s+ago\b|\d+\s+(?:दिन|हफ्ते|महीने|साल)\s+पहले|\b\d+\s+(?:din|hafte|mahine|saal)\s+pehle\b/i,
    'earlier timeframe',
  ],
  [
    /\bold (?:alert|message|forward|photo|video|clip|news)\b|पुराना (?:संदेश|अलर्ट|वीडियो|फ़ोटो|फोटो)|पुरानी (?:खबर|तस्वीर|घटना)|\bpuran[aei] (?:alert|message|forward|video|photo|khabar)\b/i,
    'old alert',
  ],
  [/\b(?:outdated|archived?)\b/i, 'outdated'],
  [
    /\bkal\s+(?:paani|pani|baadh|hua|hui|badha|badhi)\b|कल\s+(?:पानी|बाढ़|घटना|हुआ|हुई|बढ़ा|बढ़ी)|कल\s+[^\n।.!?]*\b(?:थे|था|थी|हुआ|हुई|फँसे)\b|\bkal\s+[^\n।.!?]*\b(?:the|tha|thi|hua|hui|phanse|fanse|were|was)\b/i,
    'yesterday',
  ],
]

export const historicalClausePattern = new RegExp(
  `${explicitDateSource}|` + historicalPatterns.map(([re]) => re.source).join('|'),
  'i',
)

const peopleNounSource = String.raw`(?:people|persons?|children|kids|students|residents|passengers|families|logon|log|bachche|bachchon|bacche|bacchon|vyakti|aadmi|mahila|parivar|लोग|बच्चे|बच्चों|व्यक्ति|परिवार)`

const hinglishPeopleNounPattern =
  /^(?:logon|log|bachche|bachchon|bacche|bacchon|vyakti|aadmi|mahila|parivar|लोग|बच्चे|बच्चों|व्यक्ति|परिवार)$/

const numTokenSource =
  '(?:\\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|ek|teen|char|chaar|paanch|panch)'

const rangePreserverPattern = new RegExp(
  `(${numTokenSource})\\s+(?:and|aur|और)\\s+(?=${numTokenSource}\\b)`,
  'giu',
)

const clauseSplitPattern =
  /[।.!?\n;]+|,|\s+(?:and|but|while|whereas|however|although|though|aur|lekin|par|magar|jabki|और|लेकिन|पर|मगर|जबकि)\s+/u

const countRangePattern = new RegExp(
  `([\\p{L}\\p{M}\\d]+)\\s*(?:or|to|ya|या|\\/|[-–])\\s*([\\p{L}\\p{M}\\d]+)\\s+(${peopleNounSource})`,
  'giu',
)

const countSinglePattern = new RegExp(`([\\p{L}\\p{M}\\d]+)\\s+(${peopleNounSource})`, 'giu')

const gatePattern =
  /(?:gate|गेट)\s*(?:no\.?\s*|number\s*|संख्या\s*)?([\p{L}\p{M}\d]+)(?:\s*(?:or|ya|या|\/)\s*(?:gate\s*|गेट\s*)?([\p{L}\p{M}\d]+))?/giu

const questionNowPattern = /\bis this (?:still |happening )?now\b|\bis it still\b|क्या यह अभी/i

const senderPrefixPattern =
  /^(?:from|sender|reporting\s+from|calling\s+from|main|मैं|hum|हम|mera\s+ghar|मेरा\s+घर)\s*$/i
const senderContextBeforePattern =
  /(?:^|[\s:(])(?:i\s+am|i['’]?m|we\s+are|i\s+live|i\s+am\s+calling|i['’]?m\s+calling|calling|reporting|sending|speaking|writing|located|living|based|currently|presently|staying|safe|sitting|sender(?:\s+is)?|reporter(?:\s+is)?)\s+(?:in|from|at|near)$/i
const senderPronounBeforePattern = /(?:main|मैं|hum|हम|mera ghar|मेरा घर)$/i
const senderSuffixAfterPattern =
  /^\s*(?:mein hoon|mein hun|me hoon|me hun|mein hain|se bol raha|se bol rahi|se hoon|se hun|में हूँ|में हूं|में हैं|से बोल रहा|से बोल रही|से हूँ)/i

const pushUnique = (arr: string[], val: string) => {
  if (val && !arr.includes(val)) arr.push(val)
}

export const empty = (id: number): Fact => ({
  id,
  kind: 'other',
  scene: '',
  sender: '',
  gate: '',
  count: '',
  date: '',
  detail: '',
  scenes: [],
  gates: [],
  counts: [],
  dates: [],
  urgent: false,
  correction: false,
  children: false,
  rising: false,
  trapped: false,
  blocked: false,
  needsWater: false,
  noInjuryReport: false,
  uncertain: false,
  stale: false,
  statusChanged: false,
})

/** Normalize Unicode, convert Devanagari digits to ASCII, and lowercase. */
export function normalizeInput(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[०-९]/g, (ch) => String(ch.charCodeAt(0) - 2406))
    .toLowerCase()
}

/** Split text into independent clauses while keeping numeric ranges ("3 and 5") intact. */
export function splitClauses(normalized: string): string[] {
  return normalized
    .replace(rangePreserverPattern, '$1 / ')
    .split(clauseSplitPattern)
    .map((part) => part.trim())
    .filter(Boolean)
}

function parseNumberToken(token: string, nextWord = ''): string {
  const clean = token.trim().toLowerCase()
  if (/^\d{1,4}$/.test(clean)) return clean
  if (clean === 'do') {
    return hinglishPeopleNounPattern.test(nextWord.trim().toLowerCase()) ? '2' : ''
  }
  return englishAndHindiNumbers[clean] ?? ''
}

export function isNegatedAround(
  clause: string,
  index: number,
  matchLength: number,
): { negated: boolean; ceased: boolean } {
  const cleaned = clause.replace(ignoreNegationUncertaintyPattern, ' ')
  const start = Math.max(0, index - 28)
  const end = Math.min(cleaned.length, index + matchLength + 28)
  const window = cleaned.slice(start, end)
  return {
    negated: negationPattern.test(window),
    ceased: cessationPattern.test(window),
  }
}

/** Extract explicit calendar dates and historical/outdated indicators. */
export function extractTemporal(normalized: string): {
  dates: string[]
  temporalRefs: string[]
  stale: boolean
} {
  const dates: string[] = []
  for (const m of normalized.matchAll(explicitDateGlobalPattern)) {
    pushUnique(dates, m[0].trim())
  }

  const temporalRefs: string[] = []
  for (const [pattern, label] of historicalPatterns) {
    if (pattern.test(normalized)) pushUnique(temporalRefs, label)
  }

  const stale = dates.length > 0 || temporalRefs.length > 0 || questionNowPattern.test(normalized)
  return { dates, temporalRefs, stale }
}

/** Extract distinct sender and incident cities across clauses without promoting sender-only cities. */
export function extractLocations(clauses: string[]): { scenes: string[]; senders: string[] } {
  const scenes: string[] = []
  const senders: string[] = []

  for (const clause of clauses) {
    for (const [city, globalRe] of cityGlobalMatchers) {
      for (const m of clause.matchAll(globalRe)) {
        const idx = m.index ?? 0
        const before = clause.slice(0, idx).trimEnd()
        const after = clause.slice(idx + m[0].length)

        const isNegatedCity =
          /\b(?:not(?:\s+(?:in|at|from))?|no)\s*$/i.test(before) ||
          /^\s*(?:mein |me |में )?(?:nahi|nahin|नहीं)\b/i.test(after)
        if (isNegatedCity) continue

        const isSender =
          senderPrefixPattern.test(before) ||
          senderContextBeforePattern.test(before) ||
          senderPronounBeforePattern.test(before) ||
          senderSuffixAfterPattern.test(after)

        if (isSender) {
          pushUnique(senders, city)
        } else if (!/^\s*(?:se forward|से संदेश|se message)/i.test(after) || !senders.includes(city)) {
          pushUnique(scenes, city)
        }
      }
    }
  }

  return { scenes, senders }
}

function isReplacedGateContext(before: string, after: string): boolean {
  return (
    /\b(?:instead of|rather than|in place of|replac(?:ing|ed))\s*$/i.test(before) ||
    /^\s*(?:की जगह|के बजाय|के बदले|\b(?:ki jagah|ke bajay|ke badle)\b)/i.test(after)
  )
}

function isRetractedGateContext(before: string, after: string, hasSecond: boolean): boolean {
  return (
    /\b(?:not|no|never|wrong|nahi|nahin|pehle)\s*(?:at|on)?\s*$/i.test(before) ||
    /^\s*(?:nahi|nahin|nhi|नहीं|tha|था)\b/i.test(after) ||
    (/गलती से|wrong gate/i.test(before) && !hasSecond)
  )
}

export function scanClauseGates(clause: string) {
  const gates: string[] = []
  const retracted: string[] = []
  const originals: string[] = []
  let hasPair = false

  for (const m of clause.matchAll(gatePattern)) {
    const first = parseNumberToken(m[1] || '')
    if (!first) continue
    const idx = m.index ?? 0
    const before = clause.slice(Math.max(0, idx - 28), idx)
    const after = clause.slice(idx + m[0].length, idx + m[0].length + 28)
    const second = parseNumberToken(m[2] || '')

    if (isReplacedGateContext(before, after)) {
      originals.push(first)
      if (second) {
        hasPair = true
        pushUnique(gates, second)
      }
    } else if (isRetractedGateContext(before, after, Boolean(second))) {
      pushUnique(retracted, first)
    } else {
      if (second) hasPair = true
      pushUnique(gates, first)
      if (second) pushUnique(gates, second)
    }
  }

  return { gates, retracted, originals, hasPair }
}

/** Check whether every gate candidate has a distinct non-conflicting site-bound injury claim. */
export function areInjuryClaimsCoveringGates(claims: InjuryClaim[], gateList: string[]): boolean {
  if (gateList.length <= 1 || claims.length === 0) return false
  if (claims.some((c) => c.scopeType !== 'gate' || !c.scopeValue)) return false
  const byGate = new Map<string, Set<InjuryClaim['status']>>()
  for (const claim of claims) {
    if (!byGate.has(claim.scopeValue)) byGate.set(claim.scopeValue, new Set())
    byGate.get(claim.scopeValue)?.add(claim.status)
  }
  if ([...byGate.values()].some((statuses) => statuses.size > 1)) return false
  return gateList.every((g) => byGate.has(g))
}

type GateAccumulator = {
  gates: string[]
  retractedGates: string[]
  originalGate: string
  alternativeGate: string
  correctedGate: string
  isCorrection: boolean
  conflictingClaim: boolean
  hasPair: boolean
  hasSecondSource: boolean
  hasSameClauseMultiGate: boolean
  hasRetracted: boolean
}

function applyScannedClauseGates(clause: string, acc: GateAccumulator) {
  const clauseHasCorrection = correctionPattern.test(clause)
  if (secondSourceCuePattern.test(clause)) {
    acc.conflictingClaim = true
    acc.hasSecondSource = true
  }

  const scanned = scanClauseGates(clause)
  for (const r of scanned.retracted) {
    acc.hasRetracted = true
    pushUnique(acc.retractedGates, r)
  }
  if (scanned.originals.length > 0) {
    acc.conflictingClaim = true
    acc.isCorrection = true
    for (const orig of scanned.originals) {
      if (!acc.gates.includes(orig)) acc.gates.unshift(orig)
    }
  }
  if (scanned.hasPair) acc.hasPair = true
  if (scanned.gates.length > 1) acc.hasSameClauseMultiGate = true
  for (const g of scanned.gates) pushUnique(acc.gates, g)

  if (scanned.originals.length > 0) {
    acc.originalGate = scanned.originals[scanned.originals.length - 1]
    const replacement = scanned.gates.find((g) => g !== acc.originalGate)
    if (replacement) {
      acc.alternativeGate = replacement
      acc.correctedGate = replacement
    }
  } else if (clauseHasCorrection && scanned.gates.length === 1) {
    acc.isCorrection = true
    acc.correctedGate = scanned.gates[0]
    acc.alternativeGate = scanned.gates[0]
  }
}

/**
 * Extract gate candidates in reported order while preserving original claims referenced in
 * replacements ("Gate 5 instead of Gate 3") and ignoring explicit single-source retractions.
 */
export function extractGates(clauses: string[]): {
  gates: string[]
  originalGate: string
  alternativeGate: string
  correctedGate: string
  retractedGates: string[]
  isCorrection: boolean
  conflictingClaim: boolean
  gateAlternative: boolean
} {
  const acc: GateAccumulator = {
    gates: [],
    retractedGates: [],
    originalGate: '',
    alternativeGate: '',
    correctedGate: '',
    isCorrection: false,
    conflictingClaim: false,
    hasPair: false,
    hasSecondSource: false,
    hasSameClauseMultiGate: false,
    hasRetracted: false,
  }
  for (const clause of clauses) applyScannedClauseGates(clause, acc)

  if (acc.hasRetracted && acc.gates.length === 1) {
    acc.isCorrection = true
    acc.correctedGate = acc.gates[0]
  }
  const gateAlternative =
    acc.hasPair ||
    acc.hasSameClauseMultiGate ||
    (acc.isCorrection && acc.gates.length > 1) ||
    (acc.hasSecondSource && acc.gates.length > 1)
  if (acc.gates.length > 1) acc.conflictingClaim = true

  return {
    gates: acc.gates,
    originalGate: acc.originalGate,
    alternativeGate: acc.alternativeGate,
    correctedGate: acc.correctedGate,
    retractedGates: acc.retractedGates,
    isCorrection: acc.isCorrection,
    conflictingClaim: acc.conflictingClaim,
    gateAlternative,
  }
}

/** Extract reported headcounts (including ranges/alternatives) while ignoring negated counts. */
export function extractCounts(clauses: string[]): string[] {
  const counts: string[] = []
  const negPrefix = /\b(?:no|not|zero|koi nahi)\s*$/i

  for (const clause of clauses) {
    const cleaned = clause.replace(ignoreNegationUncertaintyPattern, ' ')
    const rangeSpans: [number, number][] = []

    for (const m of cleaned.matchAll(countRangePattern)) {
      const start = m.index ?? 0
      const end = start + m[0].length
      if (negPrefix.test(cleaned.slice(Math.max(0, start - 20), start))) continue
      const first = parseNumberToken(m[1], m[3])
      const second = parseNumberToken(m[2], m[3])
      if (first) pushUnique(counts, first)
      if (second) pushUnique(counts, second)
      if (first || second) rangeSpans.push([start, end])
    }

    for (const m of cleaned.matchAll(countSinglePattern)) {
      const start = m.index ?? 0
      if (rangeSpans.some(([s, e]) => start >= s && start < e)) continue
      if (negPrefix.test(cleaned.slice(Math.max(0, start - 20), start))) continue
      const val = parseNumberToken(m[1], m[2])
      if (val && val !== '0') pushUnique(counts, val)
    }
  }

  return counts
}

export function extractPlaces(normalized: string): string[] {
  const found: string[] = []
  for (const [pattern, label] of placePatterns) {
    if (pattern.test(normalized)) pushUnique(found, label)
  }
  return found
}
