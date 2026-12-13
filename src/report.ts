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

export { areInjuryClaimsCoveringGates, cities, empty, flags, lists, texts, types }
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

export function localFacts(text: string, id: number): Fact {
  return analyzeMessage(text, id).fact
}

const unique = (a: string[]) => [...new Set(a.filter(Boolean))]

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

function formatScopedInjury(claim: InjuryClaim, h: boolean): string {
  const loc =
    claim.scopeType === 'gate'
      ? (h ? 'गेट ' : 'Gate ') + claim.scopeValue
      : claim.scopeValue || (h ? 'अज्ञात स्थान' : 'unspecified location')
  if (claim.status === 'none') {
    return h ? `${loc}: चोट की सूचना नहीं` : `${loc}: No injuries reported`
  }
  if (claim.count === '1') {
    return h ? `${loc}: 1 व्यक्ति घायल बताया गया` : `${loc}: 1 person reported injured`
  }
  if (claim.count) {
    return h
      ? `${loc}: ${claim.count} लोग घायल बताए गए`
      : `${loc}: ${claim.count} people reported injured`
  }
  return h ? `${loc}: घायल होने की सूचना` : `${loc}: Injury reported`
}

/** Combine per-source facts and multi-candidate metadata without merging or inventing claims. */
export function combine(facts: Fact[], messages: string[], metas: SourceMeta[] = []) {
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

  const scenes = collect('scenes', 'scene', 'scenes')
  const senders = unique([...metas.flatMap((m) => m.senders), ...facts.map((f) => f.sender)])
  const gates = collect('gates', 'gate', 'gates')
  const counts = collect('counts', 'count', 'counts')
  const dates = unique([...facts.flatMap((f) => f.dates), ...facts.map((f) => f.date)])
  const places = unique([...metas.flatMap((m) => m.places), ...facts.map((f) => f.detail)])
  const temporalRefs = unique(metas.flatMap((m) => m.temporalRefs))

  const kinds = [...new Set(facts.map((f) => f.kind).filter((k) => k !== 'other'))]
  const complementaryFloodRelief =
    kinds.length === 2 && kinds.includes('flood') && kinds.includes('relief') && scenes.length <= 1
  const kind: Kind = kinds.length === 1 ? kinds[0] : complementaryFloodRelief ? 'flood' : 'other'
  const some = (k: (typeof flags)[number]) => facts.some((f) => f[k])

  const rising = some('rising')
  const trapped = some('trapped')
  const blocked = some('blocked')
  const hasNegRising = metas.some((m) => m.negatedRising)
  const hasNegTrapped = metas.some((m) => m.negatedTrapped)
  const hasNegBlocked = metas.some((m) => m.negatedBlocked)
  const hasNegFlood = metas.some((m) => m.negatedFlood)

  const safeCounts = unique(metas.flatMap((m) => m.safeCounts))
  const safeChildren = metas.some((m) => m.safeChildren)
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

  const injuryClaims = mergeInjuryClaims(facts, metas)
  const injuredCounts = unique(
    injuryClaims.filter((c) => c.status === 'injured' && c.count).map((c) => c.count),
  )
  const injuryReported =
    metas.some((m) => m.injuryReported) ||
    kinds.includes('medical') ||
    injuryClaims.some((c) => c.status === 'injured')
  const noInjuryReport = some('noInjuryReport') || injuryClaims.some((c) => c.status === 'none')
  const injuryConflict = hasInjuryConflict(injuryClaims)

  const waterStoppedRising =
    metas.some((m) => m.waterStoppedRising) ||
    facts.some((f, idx) => Boolean(metas[idx]?.isMedia && f.kind === 'flood' && f.statusChanged))
  const hasExplicitWaterUpdateCue = metas.some((m) => !m.isMedia && m.waterStoppedRising)
  const roadCleared = metas.some((m) => m.roadCleared)
  const trappedResolved = metas.some((m) => m.trappedResolved)
  const waterStatusConflict = rising && waterStoppedRising
  const roadStatusConflict = blocked && roadCleared

  const polarityConflict =
    (rising && hasNegRising) ||
    (trapped && hasNegTrapped) ||
    (blocked && hasNegBlocked) ||
    (kinds.includes('flood') && hasNegFlood) ||
    waterStatusConflict ||
    roadStatusConflict ||
    injuryConflict

  const cleaned = messages
    .map((m) =>
      m
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/[.।!?,;:'"’”]+$/g, '')
        .trim(),
    )
    .filter(Boolean)

  // Determine chronological gate roles strictly from explicit replacement text or text retraction cues.
  let originalGate = metas.map((m) => m.originalGate).find(Boolean) || ''
  let corrected = metas.map((m) => m.alternativeGate).find(Boolean) || ''

  if (!originalGate && !corrected && facts.length > 1) {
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
              j !== i &&
              !metas[j]?.isMedia &&
              /\b(?:pehle|first|earlier|initially|previous)\b|पहले|पिछले/i.test(
                messages[facts[j].id - 1] || '',
              ),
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
      !areInjuryClaimsCoveringGates(injuryClaims, gates))

  const uncertain = some('uncertain') || gateConflict || counts.length > 1 || scenes.length > 1
  const stale = some('stale') || dates.length > 0 || temporalRefs.length > 0
  const statusChanged = some('statusChanged')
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
    trappedCounts,
    safeCounts,
    safeChildren,
    trappedChildren,
    injuryReported,
    injuryConflict,
    injuryClaims,
    injuredCounts,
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
    noInjuryReport,
    uncertain,
    stale,
    statusChanged,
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

export function localBrief(messages: string[]): Brief {
  const parsed = messages.map((m, i) => analyzeMessage(m, i + 1))
  return combine(
    parsed.map((p) => p.fact),
    messages,
    parsed.map((p) => p.meta),
  )
}

export function title(b: Brief, h: boolean) {
  return b.kind === 'flood' && b.places.includes('School')
    ? h
      ? 'स्कूल के पास बाढ़'
      : 'Flooding near a school'
    : labels[b.kind][+h]
}

export function summary(b: Brief, h: boolean) {
  const isFloodReliefPair =
    b.kinds.length === 2 &&
    b.kinds.includes('flood') &&
    b.kinds.includes('relief') &&
    b.scenes.length <= 1
  if (b.kinds.length > 1 && !isFloodReliefPair) {
    return h
      ? 'अलग-अलग घटनाओं का ज़िक्र है। हर स्रोत जाँचें।'
      : 'Several incident types were mentioned. Check each source separately.'
  }

  if (b.stale && !b.urgent) {
    if (b.trapped) {
      return b.trappedChildren
        ? h
          ? 'पिछले समय या पुराने संदेश में बच्चों के फँसे होने का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।'
          : 'Past or dated reports mention children were stranded; current conditions remain unconfirmed.'
        : h
          ? 'पिछले समय या पुराने संदेश में लोगों के फँसे होने का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।'
          : 'Past or dated reports mention people were stranded; current conditions remain unconfirmed.'
    }
    if (b.kind === 'flood') {
      return h
        ? 'पिछले समय या पुरानी तारीख की बाढ़ का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।'
        : 'Past or dated flooding was mentioned; current conditions remain unconfirmed.'
    }
    return h
      ? 'पिछले समय या पुराने संदेश का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।'
      : 'Past or dated report; current conditions remain unconfirmed.'
  }

  const pos: string[] = []
  if (b.waterStatusConflict) {
    const mediaOnlyWaterConflict = !b.hasExplicitWaterUpdateCue && b.metas.some((m) => m.isMedia)
    pos.push(
      mediaOnlyWaterConflict
        ? h
          ? 'एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की बात कही गई है'
          : 'one source reports rising water while another reports water is no longer rising'
        : h
          ? 'पहले पानी बढ़ने की बात कही गई थी, जबकि एक अपडेट में पानी बढ़ना रुकने की बात कही गई है'
          : 'water was earlier reported rising, while an update reports water is no longer rising',
    )
  } else if (b.rising) {
    pos.push(h ? 'पानी बढ़ रहा है' : 'water is rising')
  }

  if (b.trapped) {
    pos.push(
      b.trappedChildren
        ? h
          ? 'बच्चों के फँसे होने की सूचना है'
          : 'children may be stranded'
        : h
          ? 'लोग फँसे हो सकते हैं'
          : 'people may be stranded',
    )
  }
  if (b.blocked && !b.roadStatusConflict) {
    pos.push(h ? 'रास्ता बंद है' : 'the road is blocked')
  } else if (b.roadStatusConflict) {
    pos.push(
      h
        ? 'रास्ता बंद होने और खुलने के परस्पर विरोधी दावे हैं'
        : 'conflicting reports on whether the road is blocked or cleared',
    )
  }

  let separateInjurySentence = ''
  if (b.injuryConflict) {
    pos.push(
      h
        ? 'चोट लगने की सूचना है, साथ ही चोट न होने का विरोधी दावा भी है'
        : 'injuries were reported alongside a conflicting no-injury claim',
    )
  } else if (b.injuryReported && b.noInjuryReport) {
    const oneInjured = b.injuredCounts.length === 1 && b.injuredCounts[0] === '1'
    if (
      !pos.length &&
      !b.needsWater &&
      !b.waterStoppedRising &&
      !b.roadCleared &&
      !b.trappedResolved &&
      !b.statusChanged &&
      !b.negatedTrapped &&
      !b.negatedRising &&
      !b.negatedBlocked &&
      !b.negatedFlood
    ) {
      separateInjurySentence = oneInjured
        ? h
          ? 'एक व्यक्ति के घायल होने की सूचना है। एक अलग स्थान पर किसी को चोट न होने की सूचना है।'
          : 'One person was reported injured. No injuries were reported at a separate location.'
        : h
          ? 'घायल होने की सूचना है। एक अलग स्थान पर किसी को चोट न होने की सूचना है।'
          : 'Injuries were reported. No injuries were reported at a separate location.'
    } else {
      pos.push(
        oneInjured
          ? h
            ? 'एक व्यक्ति के घायल होने की सूचना है और एक अलग स्थान पर चोट न होने की सूचना है'
            : 'one person was reported injured while no injuries were reported at a separate location'
          : h
            ? 'घायल होने की सूचना है और एक अलग स्थान पर चोट न होने की सूचना है'
            : 'injuries were reported while no injuries were reported at a separate location',
      )
    }
  } else if (b.injuryReported) {
    pos.push(h ? 'घायल होने की सूचना है' : 'injuries have been reported')
  } else if (b.noInjuryReport) {
    pos.push(h ? 'चोट की सूचना नहीं मिली है' : 'no injuries have been reported')
  }
  if (separateInjurySentence) return separateInjurySentence

  if (b.needsWater) pos.push(h ? 'पीने के पानी की ज़रूरत है' : 'drinking water is needed')

  const obs: string[] = []
  if (b.waterStoppedRising && !b.rising) {
    obs.push(h ? 'पानी अब नहीं बढ़ रहा बताया गया है' : 'water is reported as no longer rising')
  }
  if (b.roadCleared && !b.blocked) {
    obs.push(h ? 'रास्ता अब खुला बताया गया है' : 'the road is reported no longer blocked')
  }
  if (b.trappedResolved && !b.trapped) {
    obs.push(h ? 'अब कोई फँसा नहीं बताया गया है' : 'people are reported no longer stranded')
  }
  if (b.statusChanged && !b.waterStoppedRising && !b.roadCleared && !b.trappedResolved) {
    obs.push(h ? 'स्थिति बदलने की सूचना है' : 'the situation is reported to have changed')
  }
  if (b.negatedTrapped) obs.push(h ? 'कोई फँसा नहीं बताया गया है' : 'no one is reported trapped')
  if (b.negatedRising)
    obs.push(h ? 'पानी नहीं बढ़ रहा बताया गया है' : 'water is not reported to be rising')
  if (b.negatedBlocked)
    obs.push(h ? 'रास्ता बंद नहीं बताया गया है' : 'the road is reported not blocked')
  if (b.negatedFlood) obs.push(h ? 'बाढ़ नहीं बताई गई है' : 'no flooding is reported')

  const combined = [...pos, ...obs]
  if (combined.length) {
    if (h) return 'संदेश के अनुसार ' + combined.join(' और ') + '।'
    const verb = pos.length ? 'suggest' : 'state that'
    return `Sources ${verb} ` + new Intl.ListFormat('en').format(combined) + '.'
  }

  return {
    collision: ['A road accident has been reported.', 'सड़क दुर्घटना की सूचना है।'],
    missing: ['Someone was reported missing.', 'किसी के लापता होने की सूचना है।'],
    relief: ['A request for supplies was reported.', 'सामग्री की ज़रूरत बताई गई है।'],
    offer: ['Someone is offering assistance.', 'मदद की पेशकश की गई है।'],
    flood: ['Possible flooding was mentioned.', 'बाढ़ का ज़िक्र है।'],
    medical: ['A medical emergency was reported.', 'चिकित्सा आपात स्थिति की सूचना है।'],
    other: [
      'Review the sources and fill any gaps before sharing.',
      'साझा करने से पहले स्रोत जाँचें और जानकारी पूरी करें।',
    ],
  }[b.kind][+h]
}

export function warning(b: Brief, h: boolean) {
  const out: string[] = []
  if (b.scenes.length > 1) {
    out.push((h ? 'अलग-अलग जगहें — ' : 'Locations differ — ') + b.scenes.join(' / '))
  }
  if (b.gates.length > 1 && b.gateConflict) {
    if (b.originalGate && b.corrected) {
      out.push(
        h
          ? `गेट की जानकारी में विरोधाभास है। पहले गेट ${b.originalGate} बताया गया था। बाद के संदेश में गेट ${b.corrected} का ज़िक्र है। सही गेट की पुष्टि नहीं हुई है।`
          : `Conflicting gate information. Gate ${b.originalGate} was originally reported. A later message mentions Gate ${b.corrected}. The correct gate remains unverified.`,
      )
    } else {
      const list = b.gates.map((g) => (h ? 'गेट ' : 'Gate ') + g).join(h ? ' या ' : ' or ')
      const tail = b.uncertain
        ? h
          ? 'स्रोत अनिश्चित या अलग हैं। सही गेट की पुष्टि नहीं हुई है।'
          : 'Sources are uncertain or disagree. The correct gate remains unverified.'
        : h
          ? 'दोनों संदेश अलग हैं। सही गेट की पुष्टि नहीं हुई है।'
          : 'Sources disagree. The correct gate remains unverified.'
      out.push(`${list}? ${tail}`)
    }
  }
  if (b.counts.length > 1) {
    out.push((h ? 'अलग-अलग संख्याएँ — ' : 'Headcounts differ — ') + b.counts.join(' / '))
  }
  if (b.dates.length > 1) {
    out.push((h ? 'अलग-अलग तारीखें — ' : 'Dates differ — ') + b.dates.join(' / '))
  }
  if (
    b.kinds.length > 1 &&
    !(
      b.kinds.length === 2 &&
      b.kinds.includes('flood') &&
      b.kinds.includes('relief') &&
      b.scenes.length <= 1
    )
  ) {
    out.push(
      b.kinds.map((k) => labels[k][+h]).join(' / ') +
        (h ? '। एक ही घटना है या नहीं, जाँचें।' : '. Check if these refer to one event.'),
    )
  }
  if (b.waterStatusConflict) {
    const mediaOnlyWaterConflict = !b.hasExplicitWaterUpdateCue && b.metas.some((m) => m.isMedia)
    out.push(
      mediaOnlyWaterConflict
        ? h
          ? 'जल स्तर को लेकर विरोधी दावे हैं — एक स्रोत में पानी बढ़ने और दूसरे में पानी न बढ़ने की बात कही गई है।'
          : 'Water-level reports conflict — one source reports rising water while another reports water is no longer rising.'
        : h
          ? 'जल स्तर की जानकारी में बदलाव/विरोधाभास है — पहले पानी बढ़ने और बाद में न बढ़ने की बात कही गई है।'
          : 'Water-level status changed or conflicts — rising water was reported alongside an update that water is no longer rising.',
    )
  }
  if (b.injuryConflict) {
    out.push(h ? 'चोट को लेकर स्रोतों में विरोधाभास है।' : 'Sources give conflicting injury claims.')
  } else if (b.polarityConflict && !b.waterStatusConflict) {
    out.push(
      h
        ? 'खतरे की स्थिति को लेकर स्रोतों में विरोधाभास है।'
        : 'Sources conflict on whether hazards are active or absent.',
    )
  }
  if (b.repeated) {
    out.push(
      h ? 'संदेश दोहराया गया है। संख्या जोड़ी नहीं गई।' : 'Possible duplicate. Counts were not added.',
    )
  }
  if (b.stale) {
    if (b.dates.length) {
      out.push(h ? 'आज की स्थिति की पुष्टि करें।' : 'Original date supplied. Check the current status.')
    } else if (b.temporalRefs.length) {
      out.push(
        h
          ? `संदेश पुराना हो सकता है (${b.temporalRefs.join(', ')})। वर्तमान स्थिति की पुष्टि करें।`
          : `Report may be outdated (${b.temporalRefs.join(', ')}). Check the current status.`,
      )
    } else {
      out.push(h ? 'वर्तमान स्थिति की पुष्टि करें।' : 'Check the current status.')
    }
  }
  if (
    b.uncertain &&
    (!b.gateConflict || b.gates.length <= 1) &&
    b.counts.length <= 1 &&
    b.scenes.length <= 1
  ) {
    out.push(
      h
        ? 'स्रोत में अनिश्चितता बताई गई है। विवरण जाँचें।'
        : 'Source expresses uncertainty. Verify details.',
    )
  }
  return out.join(' ')
}

/** Explain why urgency was flagged or withheld based strictly on extracted evidence. */
export function urgencyReason(b: Brief, h: boolean): string {
  if (b.urgent) {
    const reasons: string[] = []
    if (b.trapped) {
      reasons.push(
        b.trappedChildren
          ? h
            ? 'बच्चों के फँसे होने की सूचना'
            : 'children possibly stranded'
          : h
            ? 'लोगों के फँसे होने की सूचना'
            : 'people possibly stranded',
      )
    }
    if (b.rising && !b.waterStatusConflict) reasons.push(h ? 'पानी बढ़ रहा है' : 'rising water')
    if (b.kinds.includes('collision')) reasons.push(h ? 'सड़क दुर्घटना' : 'road accident')
    if (b.kinds.includes('medical')) reasons.push(h ? 'चिकित्सा आपात स्थिति' : 'medical emergency')
    if (b.injuryReported && !b.kinds.includes('medical')) {
      reasons.push(h ? 'घायल होने की सूचना' : 'reported injury')
    }
    if (b.kinds.includes('missing')) reasons.push(h ? 'लापता व्यक्ति' : 'missing person')

    const waterConflictNote = b.waterStatusConflict
      ? !b.hasExplicitWaterUpdateCue && b.metas.some((m) => m.isMedia)
        ? h
          ? 'जल स्तर को लेकर विरोधी दावे हैं: एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की सूचना है। वर्तमान स्थिति की पुष्टि नहीं हुई है।'
          : 'Conflicting water-level reports: one source reports rising water and another reports water stopped rising. Current conditions are unconfirmed.'
        : h
          ? 'पहले पानी बढ़ने की सूचना थी, और बाद के संदेश में पानी बढ़ना रुकने की बात कही गई है। वर्तमान स्थिति की पुष्टि नहीं हुई है।'
          : 'Water was previously reported rising, and a later report says it stopped rising. Current conditions are unconfirmed.'
      : ''

    if (reasons.length) {
      const base =
        (h ? 'बताए गए कारण: ' : 'Reported triggers: ') + reasons.join(', ') + (h ? '।' : '.')
      return waterConflictNote ? `${base} ${waterConflictNote}` : base
    }
    if (waterConflictNote) return waterConflictNote
    return (
      (h ? 'बताए गए कारण: ' : 'Reported triggers: ') +
      (h ? 'तत्काल खतरे का संकेत' : 'immediate danger cue') +
      '.'
    )
  }
  if (b.stale) {
    return h
      ? 'समीक्षा आवश्यक: संदेश पुराना या पिछली तारीख का लगता है।'
      : 'Needs review: report references past or outdated details.'
  }
  if (b.statusChanged) {
    return h
      ? 'समीक्षा आवश्यक: स्थिति बदलने की सूचना है, पुष्टि करें।'
      : 'Needs review: situation update reported; verify locally.'
  }
  if (b.kind === 'relief') {
    return h
      ? 'सामग्री की माँग है; तत्काल बचाव आपात स्थिति नहीं बताई गई।'
      : 'Supply request without an immediate rescue danger claim.'
  }
  if (b.kind === 'offer') {
    return h
      ? 'सहायता की पेशकश; कोई आपात खतरा नहीं बताया गया।'
      : 'Offer of assistance, not an emergency alert.'
  }
  return h
    ? 'कोई सक्रिय तत्काल खतरा नहीं मिला; विवरण जाँचें।'
    : 'No active emergency trigger reported; verify details.'
}

/** List prioritized missing or unconfirmed items to clarify before sharing. */
export function missingDetails(b: Brief, h: boolean): string[] {
  const missing: string[] = []
  if (b.scenes.length > 1) {
    missing.push(h ? 'घटना का सही शहर' : 'confirmed incident city')
  } else if (!b.scene) {
    missing.push(h ? 'घटना का शहर या ज़िला' : 'incident city or district')
  }
  if (b.gates.length > 1 && b.gateConflict) {
    missing.push(h ? 'सही गेट' : 'confirmed gate')
  }
  if (b.stale) {
    missing.push(h ? 'वर्तमान स्थिति' : 'current live status')
  }
  if (b.places.includes('School')) {
    missing.push(h ? 'स्कूल का नाम या पास की पहचान' : 'school name or nearby landmark')
  } else if (b.kind === 'relief' && !b.places.includes('Camp')) {
    missing.push(h ? 'शिविर या इलाका' : 'camp name or locality')
  } else if (!b.places.length && b.kind !== 'offer') {
    missing.push(h ? 'सटीक पहचान / सड़क' : 'landmark or nearby road')
  }
  if (b.counts.length > 1) {
    missing.push(h ? 'सही संख्या' : 'confirmed headcount')
  } else if (!b.counts.length && b.kind !== 'offer' && b.kind !== 'relief') {
    missing.push(h ? 'प्रभावित लोगों की संख्या' : 'number of people affected')
  }
  if (!b.dates.length && !b.stale) {
    missing.push(h ? 'घटना या संदेश का समय' : 'report time')
  }
  return missing
}

/** Generate the highest-priority follow-up question for the input label. */
export function followUpQuestion(b: Brief, h: boolean): string {
  return followUpQuestions(b, h)[0]
}

/** Generate a prioritized list of context-specific follow-up questions. */
export function followUpQuestions(b: Brief, h: boolean): string[] {
  const questions: string[] = []
  if (b.scenes.length > 1) {
    const pair = b.scenes.join(h ? ' या ' : ' or ')
    questions.push(
      h ? `घटना किस शहर में हुई (${pair})?` : `Which city is the incident actually in (${pair})?`,
    )
  } else if (!b.scene) {
    questions.push(h ? 'घटना किस शहर या ज़िले में हुई?' : 'Which city or district is the incident in?')
  }

  if (b.gates.length > 1 && b.gateConflict) {
    const pair = b.gates.map((g) => (h ? 'गेट ' : 'Gate ') + g).join(h ? ' या ' : ' or ')
    questions.push(h ? `सही गेट कौन सा है (${pair})?` : `Which gate is correct (${pair})?`)
  }

  if (b.stale) {
    questions.push(
      h
        ? 'क्या यह स्थिति अभी भी बनी हुई है? ताज़ा स्थिति जोड़ें।'
        : 'Is this still happening right now? Add current status.',
    )
  }

  if (b.places.includes('School')) {
    questions.push(
      h
        ? 'कौन सा स्कूल है और पास की सड़क या पहचान क्या है?'
        : 'Which school or nearby road/landmark is this?',
    )
  } else if (b.kind === 'relief') {
    questions.push(
      h
        ? 'शिविर का नाम, इलाका और कितनी सामग्री चाहिए?'
        : 'Which camp or locality, and what quantity is needed?',
    )
  } else if (b.kind === 'offer') {
    questions.push(
      h
        ? 'कौन सी सामग्री और किस क्षेत्र तक पहुँचा सकते हैं?'
        : 'What supplies can you offer and which area can you reach?',
    )
  } else if (!b.places.length) {
    questions.push(h ? 'पास की सड़क या प्रमुख पहचान क्या है?' : 'What is the nearby road or landmark?')
  }

  if (b.counts.length > 1) {
    const pair = b.counts.join(h ? ' या ' : ' or ')
    questions.push(
      h ? `प्रभावित लोगों की सही संख्या क्या है (${pair})?` : `Can you confirm the headcount (${pair})?`,
    )
  }

  if (!b.dates.length && !b.stale) {
    questions.push(
      h
        ? 'मूल संदेश कब भेजा गया था या घटना कब देखी गई?'
        : 'What time was the original report sent or observed?',
    )
  }

  if (!questions.length) {
    questions.push(
      h ? 'कोई और समय या स्थिति की जानकारी जोड़ें?' : 'Any time or current status details to add?',
    )
  }

  return questions
}

/** Build ordered, human-readable evidence items for a single source card. */
export function evidenceItems(fact: Fact, meta: SourceMeta | undefined, h: boolean): string[] {
  const gates = unique([...fact.gates, ...(meta?.gates ?? []), fact.gate])
  const counts = unique([...fact.counts, ...(meta?.counts ?? []), fact.count])
  const scenes = unique([...fact.scenes, ...(meta?.scenes ?? []), fact.scene])
  const senders = unique([...(meta?.senders ?? []), fact.sender])
  const places = unique([...(meta?.places ?? []), fact.detail])
  const dates = unique([...fact.dates, fact.date])

  const scopedClaims = (meta?.injuryClaims ?? []).filter((c) => c.scopeType !== 'global')
  const scopedGateSet = new Set(
    scopedClaims.filter((c) => c.scopeType === 'gate').map((c) => c.scopeValue),
  )
  const scopedCountSet = new Set(scopedClaims.map((c) => c.count).filter(Boolean))

  let gateItems: Array<string | false> = []
  if (meta?.originalGate && meta?.alternativeGate) {
    gateItems = [
      h ? `मूल गेट: गेट ${meta.originalGate}` : `Original gate: Gate ${meta.originalGate}`,
      h
        ? `बाद में बताया गया गेट: गेट ${meta.alternativeGate}`
        : `Reported alternative: Gate ${meta.alternativeGate}`,
    ]
  } else {
    const extraGates = gates.filter((g) => !scopedGateSet.has(g))
    if (extraGates.length > 0) {
      gateItems = [(h ? 'गेट ' : 'Gate ') + extraGates.join(' / ')]
    }
  }

  const showSeparateCounts = counts.length > 1 || counts.some((c) => !scopedCountSet.has(c))
  let peopleItems: Array<string | false> = []
  if (showSeparateCounts) {
    if (counts.length === 1 && fact.children) {
      peopleItems = [h ? `प्रभावित लोग: ${counts[0]} बच्चे` : `Affected people: ${counts[0]} children`]
    } else {
      peopleItems = [
        counts.length > 0 && (h ? 'संख्या ' : 'Count ') + counts.join(' / '),
        fact.children && (h ? 'बच्चे' : 'Children'),
      ]
    }
  } else if (fact.children) {
    peopleItems = [h ? 'बच्चे' : 'Children']
  }
  if (meta?.safeCounts?.length || meta?.safeChildren) {
    peopleItems.push(
      meta.safeCounts?.length === 1 && meta.safeChildren
        ? h
          ? `सुरक्षित बताए गए: ${meta.safeCounts[0]} बच्चे`
          : `Reported safe: ${meta.safeCounts[0]} children`
        : meta.safeCounts?.length
          ? (h ? 'सुरक्षित बताए गए: ' : 'Reported safe: ') + meta.safeCounts.join(' / ')
          : h
            ? 'बच्चे सुरक्षित बताए गए'
            : 'Children reported safe',
    )
  }

  const items: Array<string | false | undefined> = [
    fact.kind !== 'other' && labels[fact.kind][+h],
    senders.length > 0 && (h ? 'भेजने वाला — ' : 'Sender — ') + senders.join(' / '),
    scenes.length > 0 && (h ? 'घटना — ' : 'Scene — ') + scenes.join(' / '),
    places.length > 0 && places.join(' · '),
    ...gateItems,
    ...peopleItems,
    dates.length > 0 && dates.join(' / '),
    meta &&
      meta.temporalRefs.length > 0 &&
      (h ? 'समय संकेत: ' : 'Timeframe: ') + meta.temporalRefs.join(', '),
    fact.rising && (h ? 'पानी बढ़ रहा है' : 'Rising water'),
    meta?.waterStoppedRising &&
      (h ? 'पानी अब नहीं बढ़ रहा (स्थिति बदली)' : 'Water no longer rising (changed)'),
    meta?.roadCleared && (h ? 'रास्ता अब खुला (स्थिति बदली)' : 'Road cleared / no longer blocked'),
    meta?.trappedResolved && (h ? 'फँसे न होने की सूचना (स्थिति बदली)' : 'Reported no longer trapped'),
    fact.statusChanged &&
      !meta?.waterStoppedRising &&
      !meta?.roadCleared &&
      !meta?.trappedResolved &&
      (fact.kind === 'flood'
        ? h
          ? 'पानी अब नहीं बढ़ रहा (स्थिति बदली)'
          : 'Water no longer rising (changed)'
        : h
          ? 'स्थिति बदली'
          : 'Situation changed'),
    meta?.negatedRising && (h ? 'पानी नहीं बढ़ रहा' : 'Water not rising'),
    fact.trapped && (h ? 'फँसे होने की सूचना' : 'Possibly stranded'),
    meta?.negatedTrapped && (h ? 'कोई फँसा नहीं बताया गया' : 'No one reported trapped'),
    fact.blocked && (h ? 'रास्ता बंद' : 'Road blocked'),
    meta?.negatedBlocked && (h ? 'रास्ता बंद नहीं' : 'Road not blocked'),
    meta?.negatedFlood && (h ? 'बाढ़ नहीं बताई गई' : 'No flooding reported'),
    ...scopedClaims.map((c) => formatScopedInjury(c, h)),
    meta?.injuryReported &&
      !scopedClaims.some((c) => c.status === 'injured') &&
      (h ? 'घायल / चोट की सूचना' : 'Injury reported'),
    fact.noInjuryReport &&
      !scopedClaims.some((c) => c.status === 'none') &&
      (h ? 'चोट की सूचना नहीं' : 'No reports of injuries'),
    fact.needsWater && (h ? 'पीने का पानी चाहिए' : 'Needs drinking water'),
    fact.correction && (h ? 'सुधार' : 'Correction'),
    fact.uncertain && (h ? 'अनिश्चित' : 'Uncertain'),
  ]

  const populated = items.filter((v): v is string => Boolean(v))
  if (populated.length > 0) {
    populated.push(h ? 'पुष्टि स्थिति: अपुष्ट' : 'Verification status: Unconfirmed')
  }
  return populated
}

/** Generate a context-aware, non-fabricated action plan for the Next steps tab. */
export function actionPlan(b: Brief, role: Role, h: boolean): string[] {
  const steps: string[] = [
    h
      ? 'भारत में तत्काल खतरे के लिए अभी 112 पर कॉल करें। यह प्रोटोटाइप कॉल या सहायता नहीं भेज सकता।'
      : 'In immediate danger in India, call 112 now. This prototype cannot place calls or dispatch help.',
  ]

  const hasRegionalShortCode = recommended(b).some(
    (r) => r.number === '1077' || r.number === '1098',
  )
  if (role === 'remote') {
    const fromPart = b.sender ? (h ? `${b.sender} से ` : `from ${b.sender} `) : ''
    const cityPart = b.scene
      ? h
        ? `और बताया गया घटनास्थल ${b.scene} में है।`
        : `while the reported incident is in ${b.scene}.`
      : h
        ? 'और घटना का शहर अभी अज्ञात है।'
        : 'and the incident city is still unconfirmed.'
    let line = h
      ? `आप ${fromPart}दूर से मदद कर रहे हैं ${cityPart}`
      : `You are helping remotely ${fromPart}${cityPart}`
    if (hasRegionalShortCode && b.scene) {
      line += h
        ? ` 1077/1098 जैसे क्षेत्रीय शॉर्ट कोड दूसरे राज्य से आपके स्थानीय ज़िले से जुड़ सकते हैं — 112 पर "${b.scene}" स्पष्ट बताएँ या नीचे दिए आधिकारिक पोर्टल लिंक का उपयोग करें।`
        : ` Regional short codes (such as 1077/1098) may route to your local district instead of ${b.scene} — tell 112 clearly that the incident is in ${b.scene}, or open the official ${b.scene} listing below.`
    }
    steps.push(line)
  } else if (role === 'here') {
    steps.push(
      h
        ? 'आपने बताया कि आप घटनास्थल पर हैं। पहले अपनी सुरक्षा सुनिश्चित करें और स्थानीय विवरण स्पष्ट साझा करें।'
        : 'You indicated you are at the scene. Prioritise immediate personal safety and share clear location details.',
    )
  } else {
    steps.push(
      h
        ? 'रिपोर्ट करने वाले की स्थिति स्पष्ट नहीं है। पुष्टि करें कि क्या कोई घटनास्थल पर मौजूद है।'
        : 'Reporter proximity is uncertain. Confirm whether someone is physically at the scene.',
    )
  }

  const reported: string[] = []
  if (b.stale && !b.urgent) {
    if (b.trapped) {
      reported.push(
        b.trappedChildren
          ? h
            ? 'पिछले समय या पुराने संदेश में बच्चों के फँसे होने का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)'
            : 'an earlier or outdated report mentioned children were stranded — verify current conditions'
          : h
            ? 'पिछले समय या पुराने संदेश में लोगों के फँसे होने का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)'
            : 'an earlier or outdated report mentioned people were stranded — verify current conditions',
      )
    } else if (b.kind === 'flood') {
      reported.push(
        h
          ? 'पिछले समय या पुराने संदेश में बाढ़ का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)'
          : 'an earlier or outdated report mentioned flooding — verify current conditions',
      )
    }
  } else {
    if (b.trapped) {
      if (b.trappedCounts.length === 1 && b.trappedChildren) {
        reported.push(
          h
            ? `${b.trappedCounts[0]} बच्चे फँसे बताए गए हैं`
            : `${b.trappedCounts[0]} children are reportedly stranded`,
        )
      } else if (b.trappedCounts.length === 1) {
        reported.push(
          h
            ? `${b.trappedCounts[0]} लोग फँसे बताए गए हैं`
            : `${b.trappedCounts[0]} people are reportedly stranded`,
        )
      } else if (b.trappedChildren) {
        reported.push(h ? 'बच्चों के फँसे होने की सूचना है' : 'children are reportedly stranded')
      } else {
        reported.push(h ? 'लोगों के फँसे होने की सूचना है' : 'people are reportedly stranded')
      }
    }
    if (b.waterStatusConflict) {
      const mediaOnlyWaterConflict = !b.hasExplicitWaterUpdateCue && b.metas.some((m) => m.isMedia)
      reported.push(
        mediaOnlyWaterConflict
          ? h
            ? 'एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की सूचना है'
            : 'one source reports rising water while another reports water stopped rising'
          : h
            ? 'पहले पानी बढ़ने की बात थी, पर बाद के अपडेट में पानी बढ़ना रुकना बताया गया है'
            : 'water was earlier reported rising alongside an update that water stopped rising',
      )
    } else if (b.rising) {
      reported.push(h ? 'पानी बढ़ रहा है' : 'rising water is reported')
    }
  }
  if (b.blocked && !b.roadStatusConflict)
    reported.push(h ? 'मुख्य रास्ता बंद बताया गया है' : 'blocked access is reported')
  if (b.roadStatusConflict) {
    reported.push(
      h
        ? 'रास्ता बंद और खुला होने के विरोधी दावे हैं'
        : 'conflicting reports on whether the road is blocked or cleared',
    )
  } else if (b.roadCleared && !b.blocked) {
    reported.push(h ? 'रास्ता अब खुला बताया गया है' : 'the road is reported no longer blocked')
  }
  if (b.injuryConflict) {
    reported.push(
      h
        ? 'चोट लगने और चोट न होने दोनों के विरोधी दावे हैं'
        : 'injuries were reported alongside a conflicting no-injury claim',
    )
  } else if (b.injuryReported && b.noInjuryReport) {
    const oneInjured = b.injuredCounts.length === 1 && b.injuredCounts[0] === '1'
    reported.push(
      oneInjured
        ? h
          ? 'एक व्यक्ति के घायल होने की सूचना है जबकि एक अलग स्थान पर चोट न होने की सूचना है'
          : 'one person was reported injured while no injuries were reported at a separate location'
        : h
          ? 'घायल होने की सूचना है जबकि एक अलग स्थान पर चोट न होने की सूचना है'
          : 'injuries were reported while no injuries were reported at a separate location',
    )
  } else if (b.injuryReported) {
    reported.push(h ? 'घायल होने की सूचना है' : 'injuries have been reported')
  }
  if (b.needsWater) reported.push(h ? 'पीने के पानी की ज़रूरत है' : 'drinking water is needed')
  if (b.waterStoppedRising && !b.rising) {
    reported.push(h ? 'पानी अब नहीं बढ़ रहा बताया गया है' : 'water is reported as no longer rising')
  }

  if (reported.length) {
    steps.push(
      (h ? 'अपुष्ट रूप से बताई गई स्थिति साझा करें: ' : 'Share reported (unverified) details: ') +
        (h ? reported.join(', ') + '।' : new Intl.ListFormat('en').format(reported) + '.'),
    )
  } else {
    steps.push(
      b.kind === 'offer'
        ? h
          ? 'दान के लिए संस्था की वेबसाइट पर निर्देश जाँचें।'
          : 'Check the organisation’s guidance before donating.'
        : h
          ? 'जो जानकारी मिली है, वही सटीक स्थान और संदर्भ के साथ साझा करें।'
          : 'Describe only what was reported, keeping claims attributed and unverified.',
    )
  }

  const gaps: string[] = []
  if (b.gates.length > 1 && b.gateConflict) {
    const pair = b.gates.map((g) => (h ? 'गेट ' : 'Gate ') + g).join(h ? ' या ' : ' vs ')
    gaps.push(
      h
        ? `गेट की जानकारी अनिश्चित है (${pair} — अपुष्ट)`
        : `gate information is uncertain (${pair} — unverified)`,
    )
  }
  if (b.scenes.length > 1) {
    gaps.push(
      h
        ? `शहर के दावे अलग हैं (${b.scenes.join(' / ')})`
        : `incident city claims conflict (${b.scenes.join(' vs ')})`,
    )
  }
  if (b.counts.length > 1) {
    gaps.push(
      h
        ? `प्रभावित संख्या अलग-अलग बताई गई है (${b.counts.join(' / ')})`
        : `headcounts differ (${b.counts.join(' vs ')})`,
    )
  }
  const missing = missingDetails(b, h).filter(
    (m) =>
      m !== (h ? 'सही गेट' : 'confirmed gate') &&
      m !== (h ? 'घटना का सही शहर' : 'confirmed incident city') &&
      m !== (h ? 'सही संख्या' : 'confirmed headcount'),
  )
  if (missing.length) {
    gaps.push((h ? 'अभी अज्ञात जानकारी: ' : 'missing details: ') + missing.join(', '))
  }
  if (gaps.length) {
    steps.push(
      (h ? 'अनिश्चितता और अधूरी जानकारी साफ़ बताएँ — ' : 'State uncertainties and gaps clearly — ') +
        gaps.join('; ') +
        (h ? '।' : '.'),
    )
  }

  return steps
}

// The shareable draft is built exclusively from controlled labels. Free text is private.
export function draft(
  b: Brief,
  h: boolean,
  privateMode: boolean,
  role: Role,
  site: string,
  extra: string,
) {
  const a = [h ? 'अभ्यास • अपुष्ट रिपोर्ट' : 'DEMO • Unverified report']
  if (privateMode) {
    a.push(
      role === 'remote'
        ? h
          ? 'मुझे यह सूचना किसी और से मिली है।'
          : 'I am relaying a message.'
        : role === 'here'
          ? h
            ? 'मैं घटनास्थल पर हूँ।'
            : 'I am at the scene.'
          : h
            ? 'स्रोत की पुष्टि नहीं है।'
            : 'The source is uncertain.',
    )
  }
  const city = privateMode || Object.hasOwn(cities, b.scene) ? b.scene : ''
  a.push(
    title(b, h) + ' — ' + (city || (h ? 'स्थान की पुष्टि नहीं' : 'location unknown')) + '.',
    summary(b, h),
  )
  if (privateMode) {
    if (b.sender) a.push((h ? 'संदेश भेजने वाला — ' : 'Sender location — ') + b.sender + '.')
    const scopedClaims = b.injuryClaims.filter((c) => c.scopeType !== 'global')
    const showLegacyGateList =
      b.gates.length === 1
        ? !scopedClaims.some((c) => c.scopeType === 'gate' && c.scopeValue === b.gates[0])
        : b.gates.length > 1 &&
          (b.gateConflict || !areInjuryClaimsCoveringGates(scopedClaims, b.gates))
    if (b.gates.length === 1 && showLegacyGateList) {
      a.push((h ? 'बताया गया गेट ' : 'Reported gate ') + b.gates[0] + '.')
    } else if (b.gates.length > 1 && showLegacyGateList) {
      if (b.originalGate && b.corrected) {
        a.push(
          h
            ? `मूल गेट: गेट ${b.originalGate}। बाद में बताया गया गेट: गेट ${b.corrected}।`
            : `Original gate: Gate ${b.originalGate}. Reported alternative: Gate ${b.corrected}.`,
        )
      } else {
        a.push(
          (h ? 'बताए गए गेट: ' : 'Reported gates: ') +
            b.gates.map((g) => (h ? 'गेट ' : 'Gate ') + g).join(' / ') +
            '.',
        )
      }
    }
    if (scopedClaims.length > 0) {
      a.push(
        (h ? 'स्थान के अनुसार विवरण: ' : 'Reported details by site: ') +
          scopedClaims.map((c) => formatScopedInjury(c, h)).join('; ') +
          (h ? '।' : '.'),
      )
    }
    const countBoundToSite =
      b.counts.length === 1 && !b.trapped && scopedClaims.some((c) => c.count === b.counts[0])
    if (b.counts.length === 1 && !countBoundToSite) {
      a.push((h ? 'बताई गई संख्या ' : 'Reported count ') + b.counts[0] + '.')
    }
    if (b.dates.length === 1) a.push((h ? 'मूल तारीख ' : 'Original date ') + b.dates[0] + '.')
    if (b.places.length) a.push((h ? 'पहचान — ' : 'Landmark — ') + b.places.join(' / ') + '.')
    if (warning(b, h)) a.push(warning(b, h))
    if (site.trim()) a.push((h ? 'मेरी जानकारी — ' : 'My clarification — ') + site.trim())
    if (extra.trim()) a.push(extra.trim())
  } else if (b.stale) {
    a.push(
      h
        ? 'संदेश पुराना हो सकता है; वर्तमान स्थिति की पुष्टि करें।'
        : 'Report may be outdated; check current conditions.',
    )
  } else if (warning(b, h)) {
    a.push(h ? 'विवरण जाँचना बाकी है।' : 'Some details still need checking.')
  }
  return a.join(' ')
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
