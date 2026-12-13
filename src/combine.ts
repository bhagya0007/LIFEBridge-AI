// Multi-source aggregation, conflict resolution, and verified resource recommendation.
import {
  analyzeMessage,
  areInjuryClaimsCoveringGates,
  cities,
  empty,
  flags,
  lists,
  texts,
  types,
  type Fact,
  type InjuryClaim,
  type Kind,
  type SourceMeta,
} from './parser.ts'

export { analyzeMessage, areInjuryClaimsCoveringGates, cities, empty, flags, lists, texts, types }
export type { Fact, InjuryClaim, Kind, SourceMeta }

export type Role = 'here' | 'remote' | 'unsure'
export type Attachment = { file: File; kind: 'audio' | 'image' }
export type AnalysisOutcome =
  'sample' | 'local' | 'gemini' | 'fallback' | 'cancelled' | 'media-only-failure'

export const labels: Record<Kind, [string, string]> = {
  flood: ['Flooding', 'बाढ़'],
  collision: ['Road accident', 'सड़क दुर्घटना'],
  missing: ['Missing person', 'लापता व्यक्ति'],
  relief: ['Supply request', 'सामग्री की ज़रूरत'],
  offer: ['Offer of help', 'मदद की पेशकश'],
  medical: ['Medical emergency', 'चिकित्सा आपात स्थिति'],
  other: ['Incident report', 'घटना की रिपोर्ट'],
}

export const resources = [
  {
    name: ['Emergency response', 'आपातकालीन सहायता'],
    note: ['India · immediate danger', 'भारत · तत्काल खतरा'],
    number: '112',
    url: 'https://www.mha.gov.in/emergency-response-support-system-erss',
    origin: 'Ministry of Home Affairs',
  },
  {
    name: ['Disaster alerts', 'आपदा चेतावनी'],
    note: ['Official regional warnings', 'क्षेत्रीय चेतावनी'],
    number: '',
    url: 'https://sachet.ndma.gov.in/',
    origin: 'NDMA Sachet',
  },
  {
    name: ['Flood control rooms', 'बाढ़ नियंत्रण कक्ष'],
    note: ['Delhi only · disaster management', 'केवल दिल्ली · आपदा प्रबंधन'],
    number: '1077',
    url: 'https://ifc.delhi.gov.in/ifc/flood-control-rooms',
    origin: 'Govt. of NCT of Delhi',
  },
  {
    name: ['Child helpline', 'बाल हेल्पलाइन'],
    note: ['Ghaziabad district listing', 'गाज़ियाबाद जिला सूची'],
    number: '1098',
    url: 'https://ghaziabad.nic.in/en/helpline/',
    origin: 'Ghaziabad district',
  },
  {
    name: ['Relief programme', 'राहत कार्यक्रम'],
    note: ['Relief information and donations', 'राहत की जानकारी और दान'],
    number: '',
    url: 'https://goonj.org/rahat/',
    origin: 'Goonj Rahat',
  },
]

export const unique = (a: string[]) => [...new Set(a.filter(Boolean))]
export const enListFormat = new Intl.ListFormat('en')
export const bi = (h: boolean, en: string, hi: string) => (h ? hi : en)
export const isMediaWaterConflict = (b: Brief) =>
  !b.hasExplicitWaterUpdateCue && b.metas.some((m) => m.isMedia)

const BLOCKING_RESOURCE_KINDS = new Set<Kind>(['collision', 'missing', 'medical', 'offer'])
const EARLIER_TEXT_RE = /\b(?:pehle|first|earlier|initially|previous)\b|पहले|पिछले/i

export function isSingleCityFloodRelief(kinds: Kind[], scenes: string[]): boolean {
  return (
    kinds.length === 2 && kinds.includes('flood') && kinds.includes('relief') && scenes.length <= 1
  )
}

function upsertInjuryClaim(merged: InjuryClaim[], claim: InjuryClaim) {
  const existing = merged.find(
    (c) =>
      c.status === claim.status &&
      c.scopeType === claim.scopeType &&
      c.scopeValue === claim.scopeValue,
  )
  if (!existing) {
    merged.push({ ...claim })
  } else if (!existing.count && claim.count) {
    existing.count = claim.count
  } else if (existing.count && claim.count && existing.count !== claim.count) {
    merged.push({ ...claim })
  }
}

function mergeInjuryClaims(facts: Fact[], metas: SourceMeta[]): InjuryClaim[] {
  const merged: InjuryClaim[] = []
  facts.forEach((f, idx) => {
    const meta = metas[idx]
    if (meta?.injuryClaims?.length) {
      for (const claim of meta.injuryClaims) upsertInjuryClaim(merged, claim)
      return
    }
    const gate = meta?.gates?.length === 1 ? meta.gates[0] : !f.gates.length && f.gate ? f.gate : ''
    const scopeType: InjuryClaim['scopeType'] = gate ? 'gate' : 'global'
    const scopeValue = gate || ''
    if (meta?.injuryReported || f.kind === 'medical') {
      upsertInjuryClaim(merged, { status: 'injured', scopeType, scopeValue, count: f.count })
    }
    if (f.noInjuryReport) {
      upsertInjuryClaim(merged, { status: 'none', scopeType, scopeValue, count: '' })
    }
  })
  return merged
}

function hasInjuryConflict(claims: InjuryClaim[]): boolean {
  const pos = claims.filter((c) => c.status === 'injured')
  const neg = claims.filter((c) => c.status === 'none')
  if (!pos.length || !neg.length) return false
  return pos.some((p) =>
    neg.some(
      (n) =>
        p.scopeType === 'global' ||
        n.scopeType === 'global' ||
        p.scopeType !== n.scopeType ||
        p.scopeValue === n.scopeValue,
    ),
  )
}

function findPreviousGateForCorrection(
  facts: Fact[],
  messages: string[],
  metas: SourceMeta[],
  corrIdx: number,
  candidateAlt: string,
  gates: string[],
): string {
  const retracted = metas[corrIdx]?.retractedGates ?? []
  const explicitRetracted = retracted.find((g) => g !== candidateAlt && gates.includes(g))
  if (explicitRetracted) return explicitRetracted

  for (let j = 0; j < facts.length; j++) {
    if (j === corrIdx || metas[j]?.isMedia) continue
    if (!EARLIER_TEXT_RE.test(messages[facts[j].id - 1] || '')) continue
    for (const g of facts[j].gates) {
      if (g && g !== candidateAlt) return g
    }
    if (facts[j].gate && facts[j].gate !== candidateAlt) return facts[j].gate
  }
  return ''
}

function resolveGateTimeline(
  facts: Fact[],
  messages: string[],
  metas: SourceMeta[],
  gates: string[],
): { originalGate: string; corrected: string } {
  const originalGate = metas.map((m) => m.originalGate).find(Boolean) || ''
  const corrected = metas.map((m) => m.alternativeGate).find(Boolean) || ''
  if (originalGate || corrected) return { originalGate, corrected }

  if (facts.length > 1) {
    for (let i = 0; i < facts.length; i++) {
      if (metas[i]?.isMedia || !facts[i].correction) continue
      const corrCandidates = unique([...facts[i].gates, facts[i].gate])
      if (corrCandidates.length !== 1) continue
      const candidateAlt = corrCandidates[0]
      const prev = findPreviousGateForCorrection(facts, messages, metas, i, candidateAlt, gates)
      if (prev) return { originalGate: prev, corrected: candidateAlt }
    }
  }

  if (gates.length === 1 && facts.some((f, idx) => f.correction && !metas[idx]?.isMedia)) {
    return { originalGate: '', corrected: gates[0] }
  }
  return { originalGate: '', corrected: '' }
}

const normalizeDuplicateLine = (m: string) =>
  m
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.।!?,;:'"’”]+$/g, '')
    .trim()

function collectAggregatedFields(facts: Fact[], metas: SourceMeta[]) {
  const collect = (
    listKey: (typeof lists)[number],
    singleKey: (typeof texts)[number],
    metaKey: keyof SourceMeta,
  ) =>
    unique([
      ...facts.flatMap((f) => f[listKey]),
      ...metas.flatMap((m) => (Array.isArray(m[metaKey]) ? (m[metaKey] as string[]) : [])),
      ...facts.map((f) => f[singleKey]),
    ])

  return {
    scenes: collect('scenes', 'scene', 'scenes'),
    senders: unique([...metas.flatMap((m) => m.senders), ...facts.map((f) => f.sender)]),
    gates: collect('gates', 'gate', 'gates'),
    counts: collect('counts', 'count', 'counts'),
    dates: unique([...facts.flatMap((f) => f.dates), ...facts.map((f) => f.date)]),
    places: unique([...metas.flatMap((m) => m.places), ...facts.map((f) => f.detail)]),
    temporalRefs: unique(metas.flatMap((m) => m.temporalRefs)),
  }
}

function collectPeopleAndInjuryClaims(facts: Fact[], metas: SourceMeta[], kinds: Kind[]) {
  const injuryClaims = mergeInjuryClaims(facts, metas)
  const injuredCounts = unique(
    injuryClaims.filter((c) => c.status === 'injured' && c.count).map((c) => c.count),
  )
  const injuryReported =
    metas.some((m) => m.injuryReported) ||
    kinds.includes('medical') ||
    injuryClaims.some((c) => c.status === 'injured')
  const noInjuryReport =
    facts.some((f) => f.noInjuryReport) || injuryClaims.some((c) => c.status === 'none')
  const trappedCounts = unique(
    facts.flatMap((f, idx) =>
      metas[idx]?.trappedCounts?.length
        ? metas[idx].trappedCounts
        : f.trapped && metas[idx]?.isMedia
          ? [...f.counts, f.count]
          : [],
    ),
  )
  const trappedChildren =
    metas.some((m) => m.trappedChildren) ||
    facts.some((f, idx) => Boolean(f.trapped && f.children && metas[idx]?.isMedia))

  return {
    safeCounts: unique(metas.flatMap((m) => m.safeCounts)),
    safeChildren: metas.some((m) => m.safeChildren),
    trappedCounts,
    trappedChildren,
    injuryClaims,
    injuredCounts,
    injuryReported,
    noInjuryReport,
    injuryConflict: hasInjuryConflict(injuryClaims),
  }
}

const META_STATUS_KEYS = [
  'waterStoppedRising',
  'roadCleared',
  'trappedResolved',
  'negatedRising',
  'negatedTrapped',
  'negatedBlocked',
  'negatedFlood',
  'gateAlternative',
] as const

function reduceMetaStatus(facts: Fact[], metas: SourceMeta[], kinds: Kind[]) {
  const out = {
    waterStoppedRising: false,
    hasExplicitWaterUpdateCue: false,
    roadCleared: false,
    trappedResolved: false,
    negatedRising: false,
    negatedTrapped: false,
    negatedBlocked: false,
    negatedFlood: false,
    gateAlternative: false,
    hasMediaGate: false,
    hasFloodKind: kinds.includes('flood'),
  }

  for (let idx = 0; idx < facts.length; idx++) {
    const f = facts[idx]
    const m = metas[idx]
    if (!m) continue
    if (m.isMedia && f.kind === 'flood' && f.statusChanged) out.waterStoppedRising = true
    if (m.isMedia && (f.gates.length > 0 || Boolean(f.gate))) out.hasMediaGate = true
    if (!m.isMedia && m.waterStoppedRising) out.hasExplicitWaterUpdateCue = true
    for (const key of META_STATUS_KEYS) {
      if (m[key]) out[key] = true
    }
  }
  return out
}

function resolveGateAndUncertaintyFlags(
  facts: Fact[],
  metas: SourceMeta[],
  messages: string[],
  aggregated: ReturnType<typeof collectAggregatedFields>,
  peopleAndInjury: ReturnType<typeof collectPeopleAndInjuryClaims>,
  metaStatus: ReturnType<typeof reduceMetaStatus>,
  hasUncertainFlag: boolean,
  hasCorrectionFlag: boolean,
) {
  const { originalGate, corrected } = resolveGateTimeline(facts, messages, metas, aggregated.gates)
  const gateConflict =
    aggregated.gates.length > 1 &&
    [
      Boolean(originalGate && corrected),
      hasCorrectionFlag,
      metaStatus.gateAlternative,
      metaStatus.hasMediaGate,
      hasUncertainFlag,
      !areInjuryClaimsCoveringGates(peopleAndInjury.injuryClaims, aggregated.gates),
    ].some(Boolean)

  const uncertain = [
    hasUncertainFlag,
    gateConflict,
    aggregated.counts.length > 1,
    aggregated.scenes.length > 1,
  ].some(Boolean)

  return { originalGate, corrected, gateConflict, uncertain }
}

function buildCombinedFlags(
  facts: Fact[],
  metas: SourceMeta[],
  messages: string[],
  kinds: Kind[],
  aggregated: ReturnType<typeof collectAggregatedFields>,
  peopleAndInjury: ReturnType<typeof collectPeopleAndInjuryClaims>,
) {
  const some = (k: (typeof flags)[number]) => facts.some((f) => f[k])
  const rising = some('rising')
  const trapped = some('trapped')
  const blocked = some('blocked')
  const metaStatus = reduceMetaStatus(facts, metas, kinds)

  const waterStatusConflict = rising && metaStatus.waterStoppedRising
  const roadStatusConflict = blocked && metaStatus.roadCleared
  const polarityConflict = [
    rising && metaStatus.negatedRising,
    trapped && metaStatus.negatedTrapped,
    blocked && metaStatus.negatedBlocked,
    metaStatus.hasFloodKind && metaStatus.negatedFlood,
    waterStatusConflict,
    roadStatusConflict,
    peopleAndInjury.injuryConflict,
  ].some(Boolean)

  const gateState = resolveGateAndUncertaintyFlags(
    facts,
    metas,
    messages,
    aggregated,
    peopleAndInjury,
    metaStatus,
    some('uncertain'),
    some('correction'),
  )
  const cleaned = messages.map(normalizeDuplicateLine).filter(Boolean)
  const stale = some('stale') || aggregated.dates.length > 0 || aggregated.temporalRefs.length > 0
  const urgent = facts.some(
    (f, idx) => (f.urgent || f.rising || (f.trapped && !f.stale)) && !metas[idx]?.isHistoricalOnly,
  )

  return {
    ...gateState,
    waterStoppedRising: metaStatus.waterStoppedRising,
    hasExplicitWaterUpdateCue: metaStatus.hasExplicitWaterUpdateCue,
    roadCleared: metaStatus.roadCleared,
    trappedResolved: metaStatus.trappedResolved,
    waterStatusConflict,
    roadStatusConflict,
    repeated: unique(cleaned).length < cleaned.length,
    urgent,
    rising,
    trapped,
    children: some('children'),
    needsWater: some('needsWater'),
    blocked,
    stale,
    statusChanged: some('statusChanged'),
    negatedRising: !rising && !metaStatus.waterStoppedRising && metaStatus.negatedRising,
    negatedTrapped: !trapped && metaStatus.negatedTrapped,
    negatedBlocked: !blocked && !metaStatus.roadCleared && metaStatus.negatedBlocked,
    negatedFlood: !metaStatus.hasFloodKind && metaStatus.negatedFlood,
    polarityConflict,
  }
}

/** Combine per-source facts and multi-candidate metadata without merging or inventing claims. */
export function combine(facts: Fact[], messages: string[], metas: SourceMeta[] = []) {
  const aggregated = collectAggregatedFields(facts, metas)
  const kinds = [...new Set(facts.map((f) => f.kind).filter((k) => k !== 'other'))]
  const kind: Kind =
    kinds.length === 1
      ? kinds[0]
      : isSingleCityFloodRelief(kinds, aggregated.scenes)
        ? 'flood'
        : 'other'
  const peopleAndInjury = collectPeopleAndInjuryClaims(facts, metas, kinds)
  const combinedFlags = buildCombinedFlags(
    facts,
    metas,
    messages,
    kinds,
    aggregated,
    peopleAndInjury,
  )
  const hasMultiFieldConflict = [
    aggregated.counts,
    aggregated.scenes,
    kinds,
    aggregated.dates,
  ].some((a) => a.length > 1)

  return {
    facts,
    metas,
    kind,
    kinds,
    ...aggregated,
    ...peopleAndInjury,
    ...combinedFlags,
    scene: aggregated.scenes.length === 1 ? aggregated.scenes[0] : '',
    sender: aggregated.senders.length === 1 ? aggregated.senders[0] : '',
    conflict: combinedFlags.gateConflict || hasMultiFieldConflict || combinedFlags.polarityConflict,
  }
}

export type Brief = ReturnType<typeof combine>

export function localFacts(text: string, id: number): Fact {
  return analyzeMessage(text, id).fact
}

export function localBrief(messages: string[]): Brief {
  const facts: Fact[] = []
  const metas: SourceMeta[] = []
  for (let i = 0; i < messages.length; i++) {
    const parsed = analyzeMessage(messages[i], i + 1)
    facts.push(parsed.fact)
    metas.push(parsed.meta)
  }
  return combine(facts, messages, metas)
}

function isResourceRecommended(
  b: Brief,
  index: number,
  activeFloodSupported: boolean,
  reliefSupported: boolean,
): boolean {
  if (index === 0) return true
  if (index === 1) return activeFloodSupported
  if (index === 2) return b.scene === 'Delhi' && activeFloodSupported
  if (index === 3) {
    return b.scene === 'Ghaziabad' && (b.trappedChildren || b.children || b.kind === 'missing')
  }
  return index === 4 && reliefSupported
}

export function recommended(b: Brief) {
  const hasFlood = b.kinds.includes('flood')
  const noBlockingKind = !b.kinds.some((k) => BLOCKING_RESOURCE_KINDS.has(k))
  const activeFloodSupported =
    b.kind === 'flood' || (hasFlood && noBlockingKind && b.scenes.length <= 1)
  const reliefSupported = b.kind === 'offer' || b.kind === 'relief' || b.kinds.includes('relief')
  return resources.filter((_, i) =>
    isResourceRecommended(b, i, activeFloodSupported, reliefSupported),
  )
}
