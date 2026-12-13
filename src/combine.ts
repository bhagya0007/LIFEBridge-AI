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

export function isSingleCityFloodRelief(kinds: Kind[], scenes: string[]): boolean {
  return (
    kinds.length === 2 && kinds.includes('flood') && kinds.includes('relief') && scenes.length <= 1
  )
}

function mergeInjuryClaims(facts: Fact[], metas: SourceMeta[]): InjuryClaim[] {
  const merged: InjuryClaim[] = []
  const addClaim = (claim: InjuryClaim) => {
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

  facts.forEach((f, idx) => {
    const meta = metas[idx]
    if (meta?.injuryClaims?.length) {
      for (const claim of meta.injuryClaims) addClaim(claim)
      return
    }
    const gate = meta?.gates?.length === 1 ? meta.gates[0] : !f.gates.length && f.gate ? f.gate : ''
    const scopeType: InjuryClaim['scopeType'] = gate ? 'gate' : 'global'
    const scopeValue = gate || ''
    if (meta?.injuryReported || f.kind === 'medical') {
      addClaim({ status: 'injured', scopeType, scopeValue, count: f.count })
    }
    if (f.noInjuryReport) {
      addClaim({ status: 'none', scopeType, scopeValue, count: '' })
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

function resolveGateTimeline(
  facts: Fact[],
  messages: string[],
  metas: SourceMeta[],
  gates: string[],
): { originalGate: string; corrected: string } {
  let originalGate = metas.map((m) => m.originalGate).find(Boolean) || ''
  let corrected = metas.map((m) => m.alternativeGate).find(Boolean) || ''

  if (!originalGate && !corrected && facts.length > 1) {
    const earlierTextRe = /\b(?:pehle|first|earlier|initially|previous)\b|पहले|पिछले/i
    for (let i = 0; i < facts.length; i++) {
      const corrFact = facts[i]
      const corrMeta = metas[i]
      if (corrMeta?.isMedia || !corrFact.correction) continue
      const corrCandidates = unique([...corrFact.gates, corrFact.gate])
      if (corrCandidates.length !== 1) continue
      const candidateAlt = corrCandidates[0]
      const retracted = corrMeta?.retractedGates ?? []
      const explicitPrev =
        retracted.find((g) => g !== candidateAlt && gates.includes(g)) ||
        facts
          .filter(
            (_, j) =>
              j !== i && !metas[j]?.isMedia && earlierTextRe.test(messages[facts[j].id - 1] || ''),
          )
          .flatMap((f) => [...f.gates, f.gate])
          .find((g) => g !== candidateAlt) ||
        ''
      if (explicitPrev) {
        originalGate = explicitPrev
        corrected = candidateAlt
        break
      }
    }
  }

  if (
    !originalGate &&
    !corrected &&
    gates.length === 1 &&
    facts.some((f, idx) => f.correction && !metas[idx]?.isMedia)
  ) {
    corrected = gates[0]
  }
  return { originalGate, corrected }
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

/** Combine per-source facts and multi-candidate metadata without merging or inventing claims. */
export function combine(facts: Fact[], messages: string[], metas: SourceMeta[] = []) {
  const { scenes, senders, gates, counts, dates, places, temporalRefs } = collectAggregatedFields(
    facts,
    metas,
  )
  const kinds = [...new Set(facts.map((f) => f.kind).filter((k) => k !== 'other'))]
  const kind: Kind =
    kinds.length === 1 ? kinds[0] : isSingleCityFloodRelief(kinds, scenes) ? 'flood' : 'other'
  const some = (k: (typeof flags)[number]) => facts.some((f) => f[k])

  const rising = some('rising')
  const trapped = some('trapped')
  const blocked = some('blocked')
  const peopleAndInjury = collectPeopleAndInjuryClaims(facts, metas, kinds)

  const waterStoppedRising =
    metas.some((m) => m.waterStoppedRising) ||
    facts.some((f, idx) => Boolean(metas[idx]?.isMedia && f.kind === 'flood' && f.statusChanged))
  const hasExplicitWaterUpdateCue = metas.some((m) => !m.isMedia && m.waterStoppedRising)
  const roadCleared = metas.some((m) => m.roadCleared)
  const trappedResolved = metas.some((m) => m.trappedResolved)
  const waterStatusConflict = rising && waterStoppedRising
  const roadStatusConflict = blocked && roadCleared

  const hasNegRising = metas.some((m) => m.negatedRising)
  const hasNegTrapped = metas.some((m) => m.negatedTrapped)
  const hasNegBlocked = metas.some((m) => m.negatedBlocked)
  const hasNegFlood = metas.some((m) => m.negatedFlood)
  const polarityConflict =
    (rising && hasNegRising) ||
    (trapped && hasNegTrapped) ||
    (blocked && hasNegBlocked) ||
    (kinds.includes('flood') && hasNegFlood) ||
    waterStatusConflict ||
    roadStatusConflict ||
    peopleAndInjury.injuryConflict

  const cleaned = messages.map(normalizeDuplicateLine).filter(Boolean)
  const { originalGate, corrected } = resolveGateTimeline(facts, messages, metas, gates)
  const hasMediaGate = facts.some(
    (f, idx) => metas[idx]?.isMedia && (f.gates.length > 0 || Boolean(f.gate)),
  )
  const gateConflict =
    gates.length > 1 &&
    (Boolean(originalGate && corrected) ||
      facts.some((f) => f.correction) ||
      metas.some((m) => m.gateAlternative) ||
      hasMediaGate ||
      some('uncertain') ||
      !areInjuryClaimsCoveringGates(peopleAndInjury.injuryClaims, gates))

  const uncertain = some('uncertain') || gateConflict || counts.length > 1 || scenes.length > 1
  const stale = some('stale') || dates.length > 0 || temporalRefs.length > 0
  const urgent = facts.some(
    (f, idx) => (f.urgent || f.rising || (f.trapped && !f.stale)) && !metas[idx]?.isHistoricalOnly,
  )

  return {
    facts,
    metas,
    kind,
    kinds,
    scenes,
    senders,
    gates,
    gateConflict,
    counts,
    ...peopleAndInjury,
    waterStoppedRising,
    hasExplicitWaterUpdateCue,
    roadCleared,
    trappedResolved,
    waterStatusConflict,
    roadStatusConflict,
    dates,
    places,
    temporalRefs,
    scene: scenes.length === 1 ? scenes[0] : '',
    sender: senders.length === 1 ? senders[0] : '',
    repeated: unique(cleaned).length < cleaned.length,
    urgent,
    rising,
    trapped,
    children: some('children'),
    needsWater: some('needsWater'),
    blocked,
    uncertain,
    stale,
    statusChanged: some('statusChanged'),
    negatedRising: !rising && !waterStoppedRising && hasNegRising,
    negatedTrapped: !trapped && hasNegTrapped,
    negatedBlocked: !blocked && !roadCleared && hasNegBlocked,
    negatedFlood: !kinds.includes('flood') && hasNegFlood,
    polarityConflict,
    originalGate,
    corrected,
    conflict:
      gateConflict || [counts, scenes, kinds, dates].some((a) => a.length > 1) || polarityConflict,
  }
}

export type Brief = ReturnType<typeof combine>

export function localFacts(text: string, id: number): Fact {
  return analyzeMessage(text, id).fact
}

export function localBrief(messages: string[]): Brief {
  const parsed = messages.map((m, i) => analyzeMessage(m, i + 1))
  return combine(
    parsed.map((p) => p.fact),
    messages,
    parsed.map((p) => p.meta),
  )
}

export function recommended(b: Brief) {
  const activeFloodSupported =
    b.kind === 'flood' ||
    (b.kinds.includes('flood') &&
      !b.kinds.some((k) => ['collision', 'missing', 'medical', 'offer'].includes(k)) &&
      b.scenes.length <= 1)
  const reliefSupported = ['offer', 'relief'].includes(b.kind) || b.kinds.includes('relief')
  return resources.filter(
    (_, i) =>
      i === 0 ||
      (i === 1 && activeFloodSupported) ||
      (i === 2 && b.scene === 'Delhi' && activeFloodSupported) ||
      (i === 3 &&
        b.scene === 'Ghaziabad' &&
        (b.trappedChildren || b.children || b.kind === 'missing')) ||
      (i === 4 && reliefSupported),
  )
}
