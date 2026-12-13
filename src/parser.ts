// Deterministic clause-level claim extraction for English, Hindi, and Hinglish messages.
import {
  areInjuryClaimsCoveringGates,
  cities,
  empty,
  extractCounts,
  extractGates,
  extractLocations,
  extractPlaces,
  extractTemporal,
  flags,
  historicalClausePattern,
  isNegatedAround,
  lists,
  normalizeInput,
  scanClauseGates,
  secondSourceCuePattern,
  splitClauses,
  texts,
  types,
  uncertaintyPattern,
  type Fact,
  type InjuryClaim,
  type Kind,
  type ParsedMessage,
  type SourceMeta,
} from './patterns.ts'

export {
  areInjuryClaimsCoveringGates,
  cities,
  empty,
  extractCounts,
  extractGates,
  extractLocations,
  extractPlaces,
  extractTemporal,
  flags,
  lists,
  normalizeInput,
  splitClauses,
  texts,
  types,
}
export type { Fact, InjuryClaim, Kind, ParsedMessage, SourceMeta }

type PolarityOutcome = 'positive' | 'negated' | 'ceased' | 'none'

type ClaimScan = {
  kind: Kind
  children: boolean
  trappedChildren: boolean
  safeChildren: boolean
  counts: string[]
  trappedCounts: string[]
  safeCounts: string[]
  rising: boolean
  trapped: boolean
  blocked: boolean
  needsWater: boolean
  injuryReported: boolean
  noInjuryReport: boolean
  injuryClaims: InjuryClaim[]
  statusChanged: boolean
  waterStoppedRising: boolean
  roadCleared: boolean
  trappedResolved: boolean
  hasTextUpdateCue: boolean
  isHistoricalOnly: boolean
  immediateDanger: boolean
  negatedRising: boolean
  negatedTrapped: boolean
  negatedBlocked: boolean
  negatedFlood: boolean
}

type MutableScan = {
  floodPositive: boolean
  reliefPositive: boolean
  offerPositive: boolean
  collisionPositive: boolean
  missingPositive: boolean
  medicalPositive: boolean
  children: boolean
  trappedChildren: boolean
  safeChildren: boolean
  counts: string[]
  trappedCounts: string[]
  safeCounts: string[]
  rising: boolean
  trapped: boolean
  blocked: boolean
  needsWater: boolean
  injuryReported: boolean
  noInjuryReport: boolean
  injuryClaims: InjuryClaim[]
  statusChanged: boolean
  waterStoppedRising: boolean
  roadCleared: boolean
  trappedResolved: boolean
  immediateDanger: boolean
  hasLiveHazard: boolean
  negatedRising: boolean
  negatedTrapped: boolean
  negatedBlocked: boolean
  negatedFlood: boolean
}

const safeGroupPattern =
  /\b(?:safe|rescued|evacuated|unharmed|ok|okay|out of danger|surakshit|bacha liy[ae]|nikal liy[ae])\b|सुरक्षित|बचा लिए|बाहर निकल/i

const injuryReportedPattern =
  /\b(?:injured|injur(?:y|ies)|hurt|casualt(?:y|ies)|bleeding|fractured?|unconscious|wound(?:ed)?|ghayal|zakhmi)\b|\bchot\b(?:\s+(?:lagi|lgi|aayi|ayi|hai))?|घायल|खून|बेहोश|चोट/i

const liveClausePattern =
  /\b(?:right now|currently|now|today|still (?:rising|trapped|stuck|stranded|blocked|flooded|happening)|again|abhi|aaj)\b|\bab\b(?!\s+(?:nahi|nahin|nhi))|अभी|ताज़ा|आज|अब(?!\s+(?:नहीं|नही))/i

const questionNowPattern = /\bis this (?:still |happening )?now\b|\bis it still\b|क्या यह अभी/i

const offerPattern =
  /\b(?:can donate|want to donate|willing to donate|wish to donate|offering|offer of help|can supply|can send food|can provide|happy to help|donate kar sakte|madad kar sakte)\b|दान (?:कर सकते|देना चाहते)|मदद की पेशकश|भेज सकते हैं/i

const needPattern =
  /\b(?:need|needed|needs|require[sd]?|shortage|running low|out of|scarce|chahiye|zaroorat|jaroorat|kami|nahi mil raha|khatam)\b|चाहिए|ज़रूरत|जरूरत|कमी|कम है|नहीं मिल रहा|खत्म/i

const needNegatedPattern =
  /\b(?:don['’]?t|do not|doesn['’]?t|does not|not)\s+need\b|\b(?:nahi|nahin)\s+chahiye\b|नहीं चाहिए/i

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

const routeNoun = String.raw`(?:\b(?:roads?|streets?|highways?|bridges?|lanes?|routes?|way|access|sadak|rasta|pul)\b|रास्ता|सड़क|सडक|पुल|मार्ग)`
const roadBlockedPattern = new RegExp(
  [
    String.raw`${routeNoun}.{0,22}?\b(?:blocked|closed|cut off|impassable|band)\b`,
    String.raw`\b(?:blocked|closed)\s+${routeNoun}`,
    /(?:रास्ता|सड़क|सडक|पुल|मार्ग).{0,16}बंद/.source,
  ].join('|'),
  'i',
)

// A cut-off route alone says nothing about the number or presence of stranded people.
const cutOffRoute = new RegExp(
  String.raw`${routeNoun}(?:\s+(?:is|are|was|were|has|have|been|remain|remains|now|still|completely|not|no longer)){0,4}\s+cut off\b`,
  'gi',
)

const noInjuryPattern =
  /\bno (?:reports? of )?injur|\bnobody (?:is |was )?(?:hurt|injured)|\bno one (?:is |was )?(?:hurt|injured)|\bno casualties\b|घायल होने की खबर नहीं|किसी को(?: भी)? चोट नहीं|कोई(?: भी)? घायल नहीं|चोट नहीं(?:\s+(?:लगी|आई|है))|\b(?:kisi ko(?: bhi)? chot nahi|koi(?: bhi)? ghayal nahi|chot nahi(?: lagi| aayi| hai)?)\b/i

const collisionPattern = /\b(?:accident|crash|collision|overturned|pileup)\b|दुर्घटना|टक्कर|हादसा/i

const missingPattern =
  /\b(?:missing (?:person|child|boy|girl|man|woman|elderly|someone)|lapata|gumshuda)\b|लापता|गुमशुदा/i

const medicalPattern =
  /\b(?:medical emergency|ambulance|unconscious|heart attack|bleeding|injured|hurt|ghayal|zakhmi)\b|चिकित्सा आपात|एम्बुलेंस|घायल|बेहोश/i

const childrenPattern =
  /\b(?:children|kids|child|students|schoolkids|bachch[eao]?)\b|बच्च[ेोा]?|छात्र/i

const immediateDangerPattern = /\bimmediate danger\b|आपात/i

function matchTrappedPeople(text: string) {
  if (!/cut off/i.test(text)) return text.match(trappedPattern)
  // Keep character offsets aligned for isNegatedAround across remaining tokens.
  return text.replace(cutOffRoute, (phrase) => ' '.repeat(phrase.length)).match(trappedPattern)
}

function matchCondition(clause: string, match: RegExpMatchArray | null): PolarityOutcome {
  if (!match) return 'none'
  const { negated, ceased } = isNegatedAround(clause, match.index ?? 0, match[0].length)
  if (ceased) return 'ceased'
  if (negated) return 'negated'
  return 'positive'
}

const pushUnique = (arr: string[], val: string) => {
  if (val && !arr.includes(val)) arr.push(val)
}

function pushInjuryClaim(list: InjuryClaim[], claim: InjuryClaim) {
  const existing = list.find(
    (c) =>
      c.status === claim.status &&
      c.scopeType === claim.scopeType &&
      c.scopeValue === claim.scopeValue,
  )
  if (!existing) {
    list.push(claim)
  } else if (!existing.count && claim.count) {
    existing.count = claim.count
  } else if (existing.count && claim.count && existing.count !== claim.count) {
    list.push(claim)
  }
}

function resolveSentenceOrFallbackGate(
  clauseGates: ReturnType<typeof scanClauseGates>,
  sentence: string,
  sentenceGates: string[],
  sentenceHasGateAlternative: boolean,
  singleMessageGate: string,
): string {
  if (clauseGates.gates.length === 1) return clauseGates.gates[0]
  if (sentenceHasGateAlternative || uncertaintyPattern.test(sentence)) return ''
  if (sentenceGates.length === 1) return sentenceGates[0]
  return sentenceGates.length === 0 ? singleMessageGate : ''
}

function resolveClauseInjuryScope(
  clause: string,
  sentence: string,
  sentenceGates: string[],
  sentenceHasGateAlternative: boolean,
  singleMessageGate: string,
  sentencePlaces: string[],
  sentenceScenes: string[],
): Pick<InjuryClaim, 'scopeType' | 'scopeValue'> {
  if (uncertaintyPattern.test(clause)) return { scopeType: 'global', scopeValue: '' }
  const clauseGates = scanClauseGates(clause)
  if (clauseGates.hasPair || clauseGates.originals.length > 0 || clauseGates.gates.length > 1) {
    return { scopeType: 'global', scopeValue: '' }
  }
  const resolvedGate = resolveSentenceOrFallbackGate(
    clauseGates,
    sentence,
    sentenceGates,
    sentenceHasGateAlternative,
    singleMessageGate,
  )
  if (resolvedGate) return { scopeType: 'gate', scopeValue: resolvedGate }
  const clausePlaces = extractPlaces(clause)
  if (clausePlaces.length === 1) return { scopeType: 'place', scopeValue: clausePlaces[0] }
  if (clausePlaces.length === 0 && sentencePlaces.length === 1) {
    return { scopeType: 'place', scopeValue: sentencePlaces[0] }
  }
  const clauseLoc = extractLocations([clause])
  if (clauseLoc.scenes.length === 1) return { scopeType: 'scene', scopeValue: clauseLoc.scenes[0] }
  if (clauseLoc.scenes.length === 0 && sentenceScenes.length === 1) {
    return { scopeType: 'scene', scopeValue: sentenceScenes[0] }
  }
  return { scopeType: 'global', scopeValue: '' }
}

function hasIncidentHazardCue(clause: string): boolean {
  return (
    risingPhrasePattern.test(clause) ||
    floodContextPattern.test(clause) ||
    Boolean(matchTrappedPeople(clause)) ||
    roadBlockedPattern.test(clause) ||
    collisionPattern.test(clause) ||
    missingPattern.test(clause) ||
    medicalPattern.test(clause) ||
    injuryReportedPattern.test(clause)
  )
}

function isSentenceLive(clauses: string[], sentenceIsReceiptOnly: boolean): boolean {
  if (sentenceIsReceiptOnly) return false
  for (const c of clauses) {
    const cLoc = extractLocations([c])
    const isSenderOnly =
      cLoc.senders.length > 0 && cLoc.scenes.length === 0 && !hasIncidentHazardCue(c)
    if (isSenderOnly) continue
    if (
      !historicalClausePattern.test(c) &&
      !questionNowPattern.test(c) &&
      liveClausePattern.test(c)
    ) {
      return true
    }
  }
  return false
}

function processClauseInjury(
  clause: string,
  clauseCounts: string[],
  resolveScope: () => Pick<InjuryClaim, 'scopeType' | 'scopeValue'>,
  state: MutableScan,
): boolean {
  if (noInjuryPattern.test(clause)) {
    state.noInjuryReport = true
    pushInjuryClaim(state.injuryClaims, { status: 'none', ...resolveScope(), count: '' })
    return true
  }
  const outcome = matchCondition(clause, clause.match(injuryReportedPattern))
  if (outcome === 'positive') {
    state.injuryReported = true
    pushInjuryClaim(state.injuryClaims, {
      status: 'injured',
      ...resolveScope(),
      count: clauseCounts.length === 1 ? clauseCounts[0] : '',
    })
  } else if (outcome === 'negated' && !uncertaintyPattern.test(clause)) {
    state.noInjuryReport = true
    pushInjuryClaim(state.injuryClaims, { status: 'none', ...resolveScope(), count: '' })
  }
  return false
}

function processClauseNeedsAndOffers(clause: string, state: MutableScan) {
  const needNegated = needNegatedPattern.test(clause)
  const hasWaterNeed =
    !needNegated &&
    (waterBottleOrDrinkingPattern.test(clause) ||
      (/\b(?:paani|pani|water)\b|पानी/i.test(clause) &&
        needPattern.test(clause) &&
        !risingPhrasePattern.test(clause) &&
        !/\b(?:paani bhar|pani bhar)\b|पानी भर/i.test(clause)))
  if (hasWaterNeed) {
    state.needsWater = true
    state.reliefPositive = true
  }
  if (offerPattern.test(clause)) {
    state.offerPositive = true
  } else if (
    !needNegated &&
    generalSupplyPattern.test(clause) &&
    (needPattern.test(clause) || /\b(?:camp|relief)\b|शिविर/i.test(clause))
  ) {
    state.reliefPositive = true
  }
}

function applyWaterAndFloodHazards(clause: string, allowActive: boolean, state: MutableScan) {
  const risingMatch =
    clause.match(risingPhrasePattern) ||
    (floodContextPattern.test(clause) ? clause.match(/\brising\b/i) : null)
  const risingOutcome = matchCondition(clause, risingMatch)
  if (
    risingOutcome === 'ceased' ||
    (risingOutcome === 'none' && waterCessationPattern.test(clause))
  ) {
    state.waterStoppedRising = true
    state.statusChanged = true
    state.floodPositive = true
  } else if (risingOutcome === 'negated') {
    state.negatedRising = true
  } else if (risingOutcome === 'positive') {
    state.floodPositive = true
    if (allowActive) {
      state.rising = true
      state.hasLiveHazard = true
    }
  }

  const floodOutcome = matchCondition(clause, clause.match(floodContextPattern))
  if (floodOutcome === 'ceased') {
    state.waterStoppedRising = true
    state.statusChanged = true
    state.floodPositive = true
  } else if (floodOutcome === 'negated') {
    state.negatedFlood = true
  } else if (floodOutcome === 'positive') {
    state.floodPositive = true
  }
}

function applyTrappedAndRoadHazards(
  clause: string,
  allowActive: boolean,
  state: MutableScan,
): boolean {
  let trappedHere = false
  const trappedOutcome = matchCondition(clause, matchTrappedPeople(clause))
  if (trappedOutcome === 'ceased') {
    state.trappedResolved = true
    state.statusChanged = true
  } else if (trappedOutcome === 'negated') {
    state.negatedTrapped = true
  } else if (trappedOutcome === 'positive') {
    state.trapped = true
    trappedHere = true
    if (allowActive) state.hasLiveHazard = true
  }

  const blockedOutcome = matchCondition(clause, clause.match(roadBlockedPattern))
  if (blockedOutcome === 'ceased') {
    state.roadCleared = true
    state.statusChanged = true
  } else if (blockedOutcome === 'negated') {
    state.negatedBlocked = true
  } else if (blockedOutcome === 'positive') {
    state.blocked = true
  }
  return trappedHere
}

function processClauseHazards(
  clause: string,
  allowActive: boolean,
  hasNoInjuryHere: boolean,
  state: MutableScan,
): { trappedHere: boolean; medicalHere: boolean } {
  applyWaterAndFloodHazards(clause, allowActive, state)
  const trappedHere = applyTrappedAndRoadHazards(clause, allowActive, state)

  if (matchCondition(clause, clause.match(collisionPattern)) === 'positive') {
    state.collisionPositive = true
    if (allowActive) state.hasLiveHazard = true
  }
  if (matchCondition(clause, clause.match(missingPattern)) === 'positive') {
    state.missingPositive = true
    if (allowActive) state.hasLiveHazard = true
  }

  let medicalHere = false
  if (!hasNoInjuryHere && matchCondition(clause, clause.match(medicalPattern)) === 'positive') {
    state.medicalPositive = true
    medicalHere = true
    if (allowActive) state.hasLiveHazard = true
  }
  if (matchCondition(clause, clause.match(immediateDangerPattern)) === 'positive') {
    state.immediateDanger = true
    if (allowActive) state.hasLiveHazard = true
  }

  return { trappedHere, medicalHere }
}

function processClausePeople(
  clause: string,
  clauseCounts: string[],
  trappedHere: boolean,
  medicalHere: boolean,
  state: MutableScan,
) {
  const childMatch = clause.match(childrenPattern)
  const hasChildrenHere = matchCondition(clause, childMatch) === 'positive'
  const isSafeHere = safeGroupPattern.test(clause) && !trappedHere && !medicalHere

  if (isSafeHere) {
    for (const c of clauseCounts) pushUnique(state.safeCounts, c)
    if (hasChildrenHere) state.safeChildren = true
    return
  }
  for (const c of clauseCounts) pushUnique(state.counts, c)
  if (hasChildrenHere) state.children = true
  if (trappedHere) {
    for (const c of clauseCounts) pushUnique(state.trappedCounts, c)
    if (hasChildrenHere) state.trappedChildren = true
  }
}

function deriveIncidentKind(s: MutableScan): Kind {
  const hasActiveEmergency =
    s.trapped || s.rising || s.collisionPositive || s.missingPositive || s.medicalPositive
  if (s.offerPositive && !hasActiveEmergency) return 'offer'
  if (s.collisionPositive) return 'collision'
  if (s.missingPositive) return 'missing'
  if (s.waterStoppedRising && !s.rising && !s.trapped && s.reliefPositive) return 'relief'
  if (s.floodPositive) return 'flood'
  if (s.medicalPositive) return 'medical'
  if (s.reliefPositive) return 'relief'
  return 'other'
}

function processSentenceClaims(
  sentence: string,
  isStale: boolean,
  singleMessageGate: string,
  state: MutableScan,
) {
  const clauses = splitClauses(sentence)
  const sentenceGateResults = clauses.map(scanClauseGates)
  const sentenceGates = [...new Set(sentenceGateResults.flatMap((g) => g.gates))]
  const sentenceHasGateAlternative = sentenceGateResults.some(
    (g) => g.hasPair || g.originals.length > 0,
  )
  const sentencePlaces = extractPlaces(sentence)
  const sentenceScenes = extractLocations([sentence]).scenes
  const sentenceHasHistorical = historicalClausePattern.test(sentence)
  const sentenceIsReceiptOnly =
    /\breceived\b.*today/i.test(sentence) &&
    !risingPhrasePattern.test(sentence) &&
    !matchTrappedPeople(sentence)
  const sentenceLive = isSentenceLive(clauses, sentenceIsReceiptOnly)

  for (const clause of clauses) {
    const clauseLive =
      sentenceLive &&
      !historicalClausePattern.test(clause) &&
      !questionNowPattern.test(clause) &&
      !sentenceIsReceiptOnly
    const allowActive = (!isStale && !sentenceHasHistorical) || clauseLive
    const clauseCounts = extractCounts([clause])
    const hasNoInjuryHere = processClauseInjury(
      clause,
      clauseCounts,
      () =>
        resolveClauseInjuryScope(
          clause,
          sentence,
          sentenceGates,
          sentenceHasGateAlternative,
          singleMessageGate,
          sentencePlaces,
          sentenceScenes,
        ),
      state,
    )
    processClauseNeedsAndOffers(clause, state)
    const { trappedHere, medicalHere } = processClauseHazards(
      clause,
      allowActive,
      hasNoInjuryHere,
      state,
    )
    processClausePeople(clause, clauseCounts, trappedHere, medicalHere, state)
  }
}

/** Analyze hazard, relief, negation, temporal scope, and predicate-scoped people claims across sentences. */
function scanClaims(normalized: string, isStale: boolean, singleMessageGate: string): ClaimScan {
  const state: MutableScan = {
    floodPositive: false,
    reliefPositive: false,
    offerPositive: false,
    collisionPositive: false,
    missingPositive: false,
    medicalPositive: false,
    children: false,
    trappedChildren: false,
    safeChildren: false,
    counts: [],
    trappedCounts: [],
    safeCounts: [],
    rising: false,
    trapped: false,
    blocked: false,
    needsWater: false,
    injuryReported: false,
    noInjuryReport: false,
    injuryClaims: [],
    statusChanged: false,
    waterStoppedRising: false,
    roadCleared: false,
    trappedResolved: false,
    immediateDanger: false,
    hasLiveHazard: false,
    negatedRising: false,
    negatedTrapped: false,
    negatedBlocked: false,
    negatedFlood: false,
  }

  const sentences = normalized
    .split(/[।.!?\n;]+/u)
    .map((s) => s.trim())
    .filter(Boolean)

  for (const sentence of sentences) {
    processSentenceClaims(sentence, isStale, singleMessageGate, state)
  }

  return {
    kind: deriveIncidentKind(state),
    children: state.children,
    trappedChildren: state.trappedChildren,
    safeChildren: state.safeChildren,
    counts: state.counts,
    trappedCounts: state.trappedCounts,
    safeCounts: state.safeCounts,
    rising: state.rising,
    trapped: state.trapped,
    blocked: state.blocked,
    needsWater: state.needsWater,
    injuryReported: state.injuryReported,
    noInjuryReport: state.noInjuryReport,
    injuryClaims: state.injuryClaims,
    statusChanged: state.statusChanged,
    waterStoppedRising: state.waterStoppedRising,
    roadCleared: state.roadCleared,
    trappedResolved: state.trappedResolved,
    hasTextUpdateCue: state.hasLiveHazard,
    isHistoricalOnly: isStale && !state.hasLiveHazard && !state.rising,
    immediateDanger: state.immediateDanger,
    negatedRising: state.negatedRising,
    negatedTrapped: state.negatedTrapped,
    negatedBlocked: state.negatedBlocked,
    negatedFlood: state.negatedFlood,
  }
}

function buildMessageFact(
  id: number,
  claims: ClaimScan,
  locations: ReturnType<typeof extractLocations>,
  gateInfo: ReturnType<typeof extractGates>,
  temporal: ReturnType<typeof extractTemporal>,
  places: string[],
  urgent: boolean,
  uncertain: boolean,
): Fact {
  return {
    id,
    kind: claims.kind,
    scene: locations.scenes.length === 1 ? locations.scenes[0] : '',
    sender: locations.senders.length === 1 ? locations.senders[0] : '',
    gate: gateInfo.correctedGate || (gateInfo.gates.length === 1 ? gateInfo.gates[0] : ''),
    count: claims.counts.length === 1 ? claims.counts[0] : '',
    date: temporal.dates[0] ?? '',
    detail: places[0] ?? '',
    scenes: locations.scenes,
    gates: gateInfo.gates,
    counts: claims.counts,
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
}

function buildMessageMeta(
  id: number,
  claims: ClaimScan,
  locations: ReturnType<typeof extractLocations>,
  gateInfo: ReturnType<typeof extractGates>,
  temporal: ReturnType<typeof extractTemporal>,
  places: string[],
  urgent: boolean,
): SourceMeta {
  return {
    id,
    isMedia: false,
    scenes: locations.scenes,
    senders: locations.senders,
    gates: gateInfo.gates,
    originalGate: gateInfo.originalGate,
    alternativeGate: gateInfo.alternativeGate,
    retractedGates: gateInfo.retractedGates,
    gateAlternative: gateInfo.gateAlternative,
    counts: claims.counts,
    trappedCounts: claims.trappedCounts,
    safeCounts: claims.safeCounts,
    safeChildren: claims.safeChildren,
    trappedChildren: claims.trappedChildren,
    injuryReported: claims.injuryReported,
    injuryClaims: claims.injuryClaims,
    waterStoppedRising: claims.waterStoppedRising,
    roadCleared: claims.roadCleared,
    trappedResolved: claims.trappedResolved,
    isHistoricalOnly: temporal.stale && !urgent,
    hasTextUpdateCue: claims.hasTextUpdateCue,
    places,
    temporalRefs: temporal.temporalRefs,
    negatedRising: claims.negatedRising,
    negatedTrapped: claims.negatedTrapped,
    negatedBlocked: claims.negatedBlocked,
    negatedFlood: claims.negatedFlood,
  }
}

function computeMessageUncertaintyAndUrgency(
  claims: ClaimScan,
  locations: ReturnType<typeof extractLocations>,
  gateInfo: ReturnType<typeof extractGates>,
  stale: boolean,
  hasMessageUncertainty: boolean,
) {
  const gatesResolved =
    !gateInfo.gateAlternative &&
    !hasMessageUncertainty &&
    areInjuryClaimsCoveringGates(claims.injuryClaims, gateInfo.gates)
  const uncertain =
    hasMessageUncertainty ||
    gateInfo.gateAlternative ||
    (gateInfo.gates.length > 1 && !gatesResolved) ||
    claims.counts.length > 1 ||
    locations.scenes.length > 1
  const hasEmergencyKind =
    claims.kind === 'collision' || claims.kind === 'medical' || claims.kind === 'missing'
  const urgent =
    (!stale || claims.hasTextUpdateCue) &&
    (claims.trapped || claims.rising || hasEmergencyKind || claims.immediateDanger)
  return { uncertain, urgent }
}

/** Parse one text source into structured Fact and predicate-scoped SourceMeta. */
export function analyzeMessage(text: string, id: number): ParsedMessage {
  const normalized = normalizeInput(text)
  const clauses = splitClauses(normalized)
  const temporal = extractTemporal(normalized)
  const locations = extractLocations(clauses)
  const gateInfo = extractGates(clauses)
  const places = extractPlaces(normalized)
  const hasMessageUncertainty = uncertaintyPattern.test(normalized)
  const isUnambiguousSingleGate =
    gateInfo.gates.length === 1 &&
    !gateInfo.gateAlternative &&
    !hasMessageUncertainty &&
    !secondSourceCuePattern.test(normalized)
  const claims = scanClaims(
    normalized,
    temporal.stale,
    isUnambiguousSingleGate ? gateInfo.gates[0] : '',
  )
  const { uncertain, urgent } = computeMessageUncertaintyAndUrgency(
    claims,
    locations,
    gateInfo,
    temporal.stale,
    hasMessageUncertainty,
  )

  return {
    fact: buildMessageFact(id, claims, locations, gateInfo, temporal, places, urgent, uncertain),
    meta: buildMessageMeta(id, claims, locations, gateInfo, temporal, places, urgent),
  }
}
