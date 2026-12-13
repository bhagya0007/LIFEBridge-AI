// Deterministic clause-level extraction for English, Hindi, and Hinglish messages.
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

export type SourceMeta = {
  id: number
  scenes: string[]
  senders: string[]
  gates: string[]
  originalGate: string
  alternativeGate: string
  counts: string[]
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

const placePatterns: [RegExp, string][] = [
  [/school|स्कूल/i, 'School'],
  [/station road|स्टेशन रोड/i, 'Station Road'],
  [/शिविर|\bcamp\b/i, 'Camp'],
  [/\bbridge\b|पुल/i, 'Bridge'],
]

const uncertaintyPattern =
  /\b(?:unsure|not sure|uncertain|unknown|maybe|possibly|might be|perhaps|could be|unconfirmed|either|confused|pata nahi|nahi pata|maloom nahi|shayad|confirm nahi)\b|पता नहीं|मालूम नहीं|शायद|अनिश्चित|पुष्टि नहीं|संभवतः|कन्फर्म नहीं/i

const ignoreNegationUncertaintyPattern =
  /\b(?:i |we )?(?:do not|don't|don’t) know[^,।.!?\n;]*|\b(?:not sure|unsure|pata nahi|nahi pata|maloom nahi|confirm nahi)\b|पता नहीं|मालूम नहीं|कन्फर्म नहीं/gi

const negationPattern =
  /\b(?:no|not|never|none|nobody|nothing|neither|nor|without|hardly|scarcely|isn['’]t|aren['’]t|wasn['’]t|weren['’]t|hasn['’]t|haven['’]t|hadn['’]t|don['’]t|doesn['’]t|didn['’]t|won['’]t|can['’]t|couldn['’]t|nahi|nahin|nhi|koi nahi|koi nhi)\b|नहीं|नही|कोई नहीं|कोई भी नहीं/i

const cessationPattern =
  /\b(?:no longer|not anymore|anymore|stopped|ceased|receded|receding|subsided|subsiding|gone down|going down|dropped|cleared|clear now|open now|opened|passable|under control|ab nahi|ab nhi|ruk gaya|ruk gayi|tham gaya|kam ho raha|kam ho rahi|utar raha|uttar raha|khula hai|khul gaya|saaf hai)\b|अब नहीं|रुक गया|रुक गई|थमा|थम गया|कम हो रहा|कम हो रही|उतर रहा|उतर रही|खुला है|खुल गया|साफ़ है/i

const correctionPattern =
  /\b(?:correction|corrected|instead of|rather than|in place of|replac(?:ing|ed)|ki jagah|ke bajay|ke badle|mistake|wrong gate|actually|update)\b|सुधार|गलती से|की जगह|के बजाय|के बदले|सही गेट\s*(?:no\.?\s*)?\d+/i

const secondSourceCuePattern =
  /\b(?:another message|second message|later message|other message|dusre message|doosre message)\b|दूसरे संदेश|दूसरा संदेश/i

const explicitDatePattern =
  /\b\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b/i

const historicalPatterns: [RegExp, string][] = [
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
    /\bkal\s+(?:paani|pani|baadh|hua|hui|badha|badhi)\b|कल\s+(?:पानी|बाढ़|घटना|हुआ|हुई|बढ़ा|बढ़ी)/i,
    'yesterday',
  ],
]

const peopleNounPattern =
  /(?:people|persons?|children|kids|students|residents|passengers|families|logon|log|bachche|bachchon|bacche|bacchon|vyakti|aadmi|mahila|parivar|लोग|बच्चे|बच्चों|व्यक्ति|परिवार)/

const hinglishPeopleNounPattern =
  /^(?:logon|log|bachche|bachchon|bacche|bacchon|vyakti|aadmi|mahila|parivar|लोग|बच्चे|बच्चों|व्यक्ति|परिवार)$/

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
  const numTok =
    '(?:\\d{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस|ek|teen|char|chaar|paanch|panch)'
  const preservedRanges = normalized.replace(
    new RegExp(`(${numTok})\\s+(?:and|aur|और)\\s+(?=${numTok}\\b)`, 'giu'),
    '$1 / ',
  )
  return preservedRanges
    .split(
      /[।.!?\n;]+|,|\s+(?:and|but|while|whereas|however|although|though|aur|lekin|par|magar|jabki|और|लेकिन|पर|मगर|जबकि)\s+/u,
    )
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

function stripUncertaintyPhrases(clause: string): string {
  return clause.replace(ignoreNegationUncertaintyPattern, ' ')
}

function isNegatedAround(
  clause: string,
  index: number,
  matchLength: number,
): { negated: boolean; ceased: boolean } {
  const cleaned = stripUncertaintyPhrases(clause)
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
  const dateRe = new RegExp(explicitDatePattern.source, 'gi')
  for (const m of normalized.matchAll(dateRe)) {
    const val = m[0].trim()
    if (val && !dates.includes(val)) dates.push(val)
  }

  const temporalRefs: string[] = []
  for (const [pattern, label] of historicalPatterns) {
    if (pattern.test(normalized) && !temporalRefs.includes(label)) {
      temporalRefs.push(label)
    }
  }

  const questionsCurrent = /\bis this (?:still |happening )?now\b|\bis it still\b|क्या यह अभी/i.test(
    normalized,
  )
  const stale = dates.length > 0 || temporalRefs.length > 0 || questionsCurrent
  return { dates, temporalRefs, stale }
}

/** Extract distinct sender and incident cities across clauses without promoting sender-only cities. */
export function extractLocations(clauses: string[]): { scenes: string[]; senders: string[] } {
  const scenes: string[] = []
  const senders: string[] = []
  const addUnique = (arr: string[], val: string) => {
    if (val && !arr.includes(val)) arr.push(val)
  }

  for (const clause of clauses) {
    for (const [city, baseRe] of Object.entries(cities)) {
      const globalRe = new RegExp(baseRe.source, 'gi')
      for (const m of clause.matchAll(globalRe)) {
        const idx = m.index ?? 0
        const before = clause.slice(0, idx).trimEnd()
        const after = clause.slice(idx + m[0].length)

        const isNegatedCity =
          /\b(?:not(?:\s+(?:in|at|from))?|no)\s*$/i.test(before) ||
          /^\s*(?:mein |me |में )?(?:nahi|nahin|नहीं)\b/i.test(after)
        if (isNegatedCity) continue

        const isSender =
          /^(?:from|sender|reporting\s+from|calling\s+from|main|मैं|hum|हम|mera\s+ghar|मेरा\s+घर)\s*$/i.test(
            before,
          ) ||
          /(?:^|[\s:(])(?:i\s+am|i['’]?m|we\s+are|i\s+live|i\s+am\s+calling|i['’]?m\s+calling|calling|reporting|sending|speaking|writing|located|living|based|currently|presently|staying|safe|sitting|sender(?:\s+is)?|reporter(?:\s+is)?)\s+(?:in|from|at|near)$/i.test(
            before,
          ) ||
          /(?:main|मैं|hum|हम|mera ghar|मेरा घर)$/i.test(before) ||
          /^\s*(?:mein hoon|mein hun|me hoon|me hun|mein hain|se bol raha|se bol rahi|se hoon|se hun|में हूँ|में हूं|में हैं|से बोल रहा|से बोल रही|से हूँ)/i.test(
            after,
          )

        if (isSender) {
          addUnique(senders, city)
          continue
        }

        const isForwardOrigin = /^\s*(?:se forward|से संदेश|se message)/i.test(after)
        if (isForwardOrigin && senders.includes(city)) continue

        addUnique(scenes, city)
      }
    }
  }

  return { scenes, senders }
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
  isCorrection: boolean
  conflictingClaim: boolean
} {
  const gates: string[] = []
  let originalGate = ''
  let alternativeGate = ''
  let correctedGate = ''
  let isCorrection = false
  let conflictingClaim = false
  let hasRetracted = false

  const gateRe =
    /(?:gate|गेट)\s*(?:no\.?\s*|number\s*|संख्या\s*)?([\p{L}\p{M}\d]+)(?:\s*(?:or|ya|या|\/)\s*(?:gate\s*|गेट\s*)?([\p{L}\p{M}\d]+))?/giu
  const addUnique = (val: string) => {
    if (val && !gates.includes(val)) gates.push(val)
  }

  for (const clause of clauses) {
    const clauseHasCorrection = correctionPattern.test(clause)
    if (secondSourceCuePattern.test(clause)) conflictingClaim = true

    const clauseOriginals: string[] = []
    const clauseNonReplaced: string[] = []

    for (const m of clause.matchAll(gateRe)) {
      const idx = m.index ?? 0
      const before = clause.slice(Math.max(0, idx - 28), idx)
      const after = clause.slice(idx + m[0].length, idx + m[0].length + 28)

      const first = parseNumberToken(m[1] || '')
      const second = parseNumberToken(m[2] || '')
      if (!first) continue

      // "X instead of Y" / "instead of Y, X" / "Y की जगह X" / "Y ki jagah X"
      const isReplacedOriginal =
        /\b(?:instead of|rather than|in place of|replac(?:ing|ed))\s*$/i.test(before) ||
        /^\s*(?:की जगह|के बजाय|के बदले|\b(?:ki jagah|ke bajay|ke badle)\b)/i.test(after)
      if (isReplacedOriginal) {
        conflictingClaim = true
        isCorrection = true
        clauseOriginals.push(first)
        if (!gates.includes(first)) gates.unshift(first)
        if (second) addUnique(second)
        continue
      }

      // Single-sender retraction ("pehle gate 2 tha", "not gate 2", "wrong gate 2").
      const isRetracted =
        /\b(?:not|no|never|wrong|nahi|nahin|pehle)\s*(?:at|on)?\s*$/i.test(before) ||
        /^\s*(?:nahi|nahin|nhi|नहीं|tha|था)\b/i.test(after) ||
        (/गलती से|wrong gate/i.test(before) && !second)

      if (isRetracted) {
        hasRetracted = true
        continue
      }

      addUnique(first)
      clauseNonReplaced.push(first)
      if (second) {
        addUnique(second)
        clauseNonReplaced.push(second)
      }
    }

    if (clauseOriginals.length > 0) {
      originalGate = clauseOriginals[clauseOriginals.length - 1]
      const replacement = clauseNonReplaced.find((g) => g !== originalGate)
      if (replacement) {
        alternativeGate = replacement
        correctedGate = replacement
      }
    } else if (clauseHasCorrection && clauseNonReplaced.length === 1) {
      isCorrection = true
      correctedGate = clauseNonReplaced[0]
      alternativeGate = clauseNonReplaced[0]
    }
  }

  if (hasRetracted && gates.length === 1) {
    isCorrection = true
    correctedGate = gates[0]
  }
  if (gates.length > 1) conflictingClaim = true

  return { gates, originalGate, alternativeGate, correctedGate, isCorrection, conflictingClaim }
}

/** Extract reported headcounts (including ranges/alternatives) while ignoring negated counts. */
export function extractCounts(clauses: string[]): string[] {
  const counts: string[] = []
  const addUnique = (val: string) => {
    if (val && !counts.includes(val)) counts.push(val)
  }

  const rangeRe = new RegExp(
    `([\\p{L}\\p{M}\\d]+)\\s*(?:or|to|ya|या|\\/|[-–])\\s*([\\p{L}\\p{M}\\d]+)\\s+(${peopleNounPattern.source})`,
    'giu',
  )
  const singleRe = new RegExp(`([\\p{L}\\p{M}\\d]+)\\s+(${peopleNounPattern.source})`, 'giu')

  for (const clause of clauses) {
    const cleaned = stripUncertaintyPhrases(clause)
    const rangeSpans: [number, number][] = []

    for (const m of cleaned.matchAll(rangeRe)) {
      const start = m.index ?? 0
      const end = start + m[0].length
      const prefix = cleaned.slice(Math.max(0, start - 20), start)
      if (/\b(?:no|not|zero|koi nahi)\s*$/i.test(prefix)) continue
      const first = parseNumberToken(m[1], m[3])
      const second = parseNumberToken(m[2], m[3])
      if (first) addUnique(first)
      if (second) addUnique(second)
      if (first || second) rangeSpans.push([start, end])
    }

    for (const m of cleaned.matchAll(singleRe)) {
      const start = m.index ?? 0
      if (rangeSpans.some(([s, e]) => start >= s && start < e)) continue
      const prefix = cleaned.slice(Math.max(0, start - 20), start)
      if (/\b(?:no|not|zero|koi nahi)\s*$/i.test(prefix)) continue
      const val = parseNumberToken(m[1], m[2])
      if (val && val !== '0') addUnique(val)
    }
  }

  return counts
}

export function extractPlaces(normalized: string): string[] {
  const found: string[] = []
  for (const [pattern, label] of placePatterns) {
    if (pattern.test(normalized) && !found.includes(label)) {
      found.push(label)
    }
  }
  return found
}

type ClaimScan = {
  kind: Kind
  children: boolean
  rising: boolean
  trapped: boolean
  blocked: boolean
  needsWater: boolean
  noInjuryReport: boolean
  statusChanged: boolean
  immediateDanger: boolean
  negatedRising: boolean
  negatedTrapped: boolean
  negatedBlocked: boolean
  negatedFlood: boolean
}

const offerPattern =
  /\b(?:can donate|want to donate|willing to donate|wish to donate|offering|offer of help|can supply|can send food|can provide|happy to help|donate kar sakte|madad kar sakte)\b|दान (?:कर सकते|देना चाहते)|मदद की पेशकश|भेज सकते हैं/i

const needPattern =
  /\b(?:need|needed|needs|require[sd]?|shortage|running low|out of|scarce|chahiye|zaroorat|jaroorat|kami|nahi mil raha|khatam)\b|चाहिए|ज़रूरत|जरूरत|कमी|कम है|नहीं मिल रहा|खत्म/i

const waterBottleOrDrinkingPattern =
  /\b(?:drinking water|potable water|water bottles?|bottled water|paani ki bottles?|pani ki bottle|clean water)\b|पीने का पानी/i

const generalSupplyPattern =
  /\b(?:food|dry food|food packets?|ration|milk|medicines?|blankets?|tents?|tarpaulin|supplies|relief material|khana|rashan)\b|भोजन|राशन|दवाइयाँ|कंबल|राहत सामग्री/i

const risingPhrasePattern =
  /(?:\b(?:water|floodwater|paani|pani|jalstar|level)\b|पानी|जलस्तर).{0,35}\b(?:rising|increasing|badh(?:ta|ti|te)?|badh raha|badh rahi)\b|(?:\b(?:water|floodwater|paani|pani|jalstar|level)\b|पानी|जलस्तर).{0,25}बढ़|\brising (?:water|floodwater)\b|बढ़ता पानी/i

const waterCessationPattern =
  /(?:\b(?:water|floodwater|paani|pani|jalstar|level)\b|पानी|जलस्तर).{0,25}\b(?:reced(?:ed|ing)|subsided|subsiding|dropping|going down|gone down|kam ho raha|kam ho rahi|utar raha|uttar raha|ruk gaya)\b|(?:\b(?:water|floodwater|paani|pani|jalstar|level)\b|पानी|जलस्तर).{0,20}(?:कम हो रहा|उतर रहा|रुक गया)/i

const floodContextPattern =
  /\b(?:flood|flooding|flooded|floodwater|waterlogged|waterlogging|water-logging|inundated|submerged|water rose|water entered|baadh|jalbharav|paani bhar|pani bhar)\b|बाढ़|पानी भर|पानी बढ़ा|जलभराव|पर पानी/i

const trappedPattern =
  /\b(?:stranded|trapped|stuck|marooned|cut off|phans[aei]?|fans[aei]?)\b|फ[ँं]?स[ाेी]?/i

const roadBlockedPattern =
  /(?:\b(?:road|street|highway|bridge|lane|route|way|access|sadak|rasta|pul)\b|रास्ता|सड़क|सडक|पुल|मार्ग).{0,22}\b(?:blocked|closed|cut off|impassable|band)\b|\b(?:blocked|closed)\s+(?:road|street|highway|bridge|lane|route)\b|(?:रास्ता|सड़क|सडक|पुल|मार्ग).{0,16}बंद/i

const noInjuryPattern =
  /\bno (?:reports? of )?injur|\bnobody (?:is |was )?(?:hurt|injured)|\bno one (?:is |was )?(?:hurt|injured)|\bno casualties\b|घायल होने की खबर नहीं|किसी को चोट नहीं|कोई घायल नहीं|\b(?:kisi ko chot nahi|koi ghayal nahi)\b/i

const collisionPattern = /\b(?:accident|crash|collision|overturned|pileup)\b|दुर्घटना|टक्कर|हादसा/i

const missingPattern =
  /\b(?:missing (?:person|child|boy|girl|man|woman|elderly|someone)|lapata|gumshuda)\b|लापता|गुमशुदा/i

const medicalPattern =
  /\b(?:medical emergency|ambulance|unconscious|heart attack|bleeding|injured|hurt)\b|चिकित्सा आपात|एम्बुलेंस|घायल|बेहोश/i

const childrenPattern =
  /\b(?:children|kids|child|students|schoolkids|bachch[eao]?)\b|बच्च[ेोा]?|छात्र/i

/** Analyze hazard, relief, negation, and cessation polarity across clauses. */
function scanClaims(clauses: string[], isStale: boolean): ClaimScan {
  let floodPositive = false
  let reliefPositive = false
  let offerPositive = false
  let collisionPositive = false
  let missingPositive = false
  let medicalPositive = false

  let children = false
  let rising = false
  let trapped = false
  let blocked = false
  let needsWater = false
  let noInjuryReport = false
  let statusChanged = false
  let immediateDanger = false

  let negatedRising = false
  let negatedTrapped = false
  let negatedBlocked = false
  let negatedFlood = false

  for (const clause of clauses) {
    if (noInjuryPattern.test(clause)) {
      noInjuryReport = true
    }

    const childMatch = clause.match(childrenPattern)
    if (childMatch) {
      const { negated } = isNegatedAround(clause, childMatch.index ?? 0, childMatch[0].length)
      if (!negated) children = true
    }

    const needNegated =
      /\b(?:don['’]?t|do not|doesn['’]?t|does not|not)\s+need\b|\b(?:nahi|nahin)\s+chahiye\b|नहीं चाहिए/i.test(
        clause,
      )
    const hasWaterNeed =
      !needNegated &&
      (waterBottleOrDrinkingPattern.test(clause) ||
        (/\b(?:paani|pani|water)\b|पानी/i.test(clause) &&
          needPattern.test(clause) &&
          !risingPhrasePattern.test(clause) &&
          !/\b(?:paani bhar|pani bhar)\b|पानी भर/i.test(clause)))
    if (hasWaterNeed) {
      needsWater = true
      reliefPositive = true
    }
    if (offerPattern.test(clause)) {
      offerPositive = true
    } else if (
      !needNegated &&
      generalSupplyPattern.test(clause) &&
      (needPattern.test(clause) || /\b(?:camp|relief)\b|शिविर/i.test(clause))
    ) {
      reliefPositive = true
    }

    const risingMatch =
      clause.match(risingPhrasePattern) ||
      (floodContextPattern.test(clause) ? clause.match(/\brising\b/i) : null)
    if (risingMatch) {
      const { negated, ceased } = isNegatedAround(
        clause,
        risingMatch.index ?? 0,
        risingMatch[0].length,
      )
      if (ceased) {
        statusChanged = true
        floodPositive = true
      } else if (negated) {
        negatedRising = true
      } else if (
        !isStale ||
        /\b(?:right now|currently|still rising|today|now|again|abhi)\b|अभी बढ़|आज/i.test(clause)
      ) {
        rising = true
        floodPositive = true
      } else {
        floodPositive = true
      }
    } else if (waterCessationPattern.test(clause)) {
      statusChanged = true
      floodPositive = true
    }

    const floodMatch = clause.match(floodContextPattern)
    if (floodMatch) {
      const { negated, ceased } = isNegatedAround(
        clause,
        floodMatch.index ?? 0,
        floodMatch[0].length,
      )
      if (ceased) {
        statusChanged = true
        floodPositive = true
      } else if (negated) {
        negatedFlood = true
      } else {
        floodPositive = true
      }
    }

    const trappedMatch = clause.match(trappedPattern)
    if (trappedMatch) {
      const { negated, ceased } = isNegatedAround(
        clause,
        trappedMatch.index ?? 0,
        trappedMatch[0].length,
      )
      if (ceased) {
        statusChanged = true
      } else if (negated) {
        negatedTrapped = true
      } else {
        trapped = true
      }
    }

    const blockedMatch = clause.match(roadBlockedPattern)
    if (blockedMatch) {
      const { negated, ceased } = isNegatedAround(
        clause,
        blockedMatch.index ?? 0,
        blockedMatch[0].length,
      )
      if (ceased) {
        statusChanged = true
      } else if (negated) {
        negatedBlocked = true
      } else {
        blocked = true
      }
    }

    const collisionMatch = clause.match(collisionPattern)
    if (collisionMatch) {
      const { negated } = isNegatedAround(
        clause,
        collisionMatch.index ?? 0,
        collisionMatch[0].length,
      )
      if (!negated) collisionPositive = true
    }

    const missingMatch = clause.match(missingPattern)
    if (missingMatch) {
      const { negated } = isNegatedAround(clause, missingMatch.index ?? 0, missingMatch[0].length)
      if (!negated) missingPositive = true
    }

    if (!noInjuryPattern.test(clause)) {
      const medicalMatch = clause.match(medicalPattern)
      if (medicalMatch) {
        const { negated } = isNegatedAround(clause, medicalMatch.index ?? 0, medicalMatch[0].length)
        if (!negated) medicalPositive = true
      }
    }

    if (/\bimmediate danger\b|आपात/i.test(clause)) {
      const match = clause.match(/\bimmediate danger\b|आपात/i)!
      const { negated } = isNegatedAround(clause, match.index ?? 0, match[0].length)
      if (!negated) immediateDanger = true
    }
  }

  const hasActiveEmergency =
    trapped || rising || collisionPositive || missingPositive || medicalPositive
  const postFloodRelief = statusChanged && !rising && !trapped && reliefPositive
  const kind: Kind =
    offerPositive && !hasActiveEmergency
      ? 'offer'
      : collisionPositive
        ? 'collision'
        : missingPositive
          ? 'missing'
          : postFloodRelief
            ? 'relief'
            : floodPositive
              ? 'flood'
              : medicalPositive
                ? 'medical'
                : reliefPositive
                  ? 'relief'
                  : 'other'

  return {
    kind,
    children,
    rising,
    trapped,
    blocked,
    needsWater,
    noInjuryReport,
    statusChanged,
    immediateDanger,
    negatedRising,
    negatedTrapped,
    negatedBlocked,
    negatedFlood,
  }
}

/** Parse one text source into structured Fact and multi-candidate SourceMeta. */
export function analyzeMessage(text: string, id: number): ParsedMessage {
  const normalized = normalizeInput(text)
  const clauses = splitClauses(normalized)
  const temporal = extractTemporal(normalized)
  const locations = extractLocations(clauses)
  const gateInfo = extractGates(clauses)
  const counts = extractCounts(clauses)
  const places = extractPlaces(normalized)
  const claims = scanClaims(clauses, temporal.stale)

  const uncertain =
    uncertaintyPattern.test(normalized) ||
    gateInfo.conflictingClaim ||
    gateInfo.gates.length > 1 ||
    counts.length > 1 ||
    locations.scenes.length > 1

  const hasCurrentUpdate =
    claims.rising ||
    /\b(?:right now|currently|still trapped|still stuck|still rising|abhi bhi)\b|अभी (?:भी|बढ़)|ताज़ा/i.test(
      normalized,
    )
  const urgent =
    (!temporal.stale || hasCurrentUpdate) &&
    (claims.trapped ||
      claims.rising ||
      ['collision', 'medical', 'missing'].includes(claims.kind) ||
      claims.immediateDanger)

  const fact: Fact = {
    id,
    kind: claims.kind,
    scene: locations.scenes.length === 1 ? locations.scenes[0] : '',
    sender: locations.senders.length === 1 ? locations.senders[0] : '',
    gate: gateInfo.correctedGate || (gateInfo.gates.length === 1 ? gateInfo.gates[0] : ''),
    count: counts.length === 1 ? counts[0] : '',
    date: temporal.dates[0] ?? '',
    detail: places[0] ?? '',
    scenes: locations.scenes,
    gates: gateInfo.gates,
    counts,
    dates: temporal.dates,
    urgent,
    correction: gateInfo.isCorrection,
    children: claims.children,
    rising: claims.rising,
    trapped: claims.trapped,
    blocked: claims.blocked,
    needsWater: claims.needsWater,
    noInjuryReport: claims.noInjuryReport,
    uncertain,
    stale: temporal.stale,
    statusChanged: claims.statusChanged,
  }

  const meta: SourceMeta = {
    id,
    scenes: locations.scenes,
    senders: locations.senders,
    gates: gateInfo.gates,
    originalGate: gateInfo.originalGate,
    alternativeGate: gateInfo.alternativeGate,
    counts,
    places,
    temporalRefs: temporal.temporalRefs,
    negatedRising: claims.negatedRising,
    negatedTrapped: claims.negatedTrapped,
    negatedBlocked: claims.negatedBlocked,
    negatedFlood: claims.negatedFlood,
  }

  return { fact, meta }
}
