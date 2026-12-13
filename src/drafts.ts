// Evidence formatting, context-aware action plans, and privacy-filtered draft generators.
import {
  areInjuryClaimsCoveringGates,
  bi,
  cities,
  enListFormat,
  isMediaWaterConflict,
  labels,
  recommended,
  unique,
  type Brief,
  type Fact,
  type InjuryClaim,
  type Role,
  type SourceMeta,
} from './combine.ts'
import { warning, missingDetails, summary, title } from './narrative.ts'

export function formatScopedInjury(claim: InjuryClaim, h: boolean): string {
  const loc =
    claim.scopeType === 'gate'
      ? bi(h, 'Gate ', 'गेट ') + claim.scopeValue
      : claim.scopeValue || bi(h, 'unspecified location', 'अज्ञात स्थान')
  if (claim.status === 'none') {
    return bi(h, `${loc}: No injuries reported`, `${loc}: चोट की सूचना नहीं`)
  }
  if (claim.count === '1') {
    return bi(h, `${loc}: 1 person reported injured`, `${loc}: 1 व्यक्ति घायल बताया गया`)
  }
  if (claim.count) {
    return bi(
      h,
      `${loc}: ${claim.count} people reported injured`,
      `${loc}: ${claim.count} लोग घायल बताए गए`,
    )
  }
  return bi(h, `${loc}: Injury reported`, `${loc}: घायल होने की सूचना`)
}

function buildGateAndPeopleEvidence(
  fact: Fact,
  meta: SourceMeta | undefined,
  gates: string[],
  counts: string[],
  scopedClaims: InjuryClaim[],
  h: boolean,
): Array<string | false> {
  const scopedGateSet = new Set(
    scopedClaims.filter((c) => c.scopeType === 'gate').map((c) => c.scopeValue),
  )
  const scopedCountSet = new Set(scopedClaims.map((c) => c.count).filter(Boolean))

  let gateItems: Array<string | false> = []
  if (meta?.originalGate && meta?.alternativeGate) {
    gateItems = [
      bi(h, `Original gate: Gate ${meta.originalGate}`, `मूल गेट: गेट ${meta.originalGate}`),
      bi(
        h,
        `Reported alternative: Gate ${meta.alternativeGate}`,
        `बाद में बताया गया गेट: गेट ${meta.alternativeGate}`,
      ),
    ]
  } else {
    const extraGates = gates.filter((g) => !scopedGateSet.has(g))
    if (extraGates.length > 0) gateItems = [bi(h, 'Gate ', 'गेट ') + extraGates.join(' / ')]
  }

  let peopleItems: Array<string | false> = []
  if (counts.length > 1 || counts.some((c) => !scopedCountSet.has(c))) {
    if (counts.length === 1 && fact.children) {
      peopleItems = [
        bi(h, `Affected people: ${counts[0]} children`, `प्रभावित लोग: ${counts[0]} बच्चे`),
      ]
    } else {
      peopleItems = [
        counts.length > 0 && bi(h, 'Count ', 'संख्या ') + counts.join(' / '),
        fact.children && bi(h, 'Children', 'बच्चे'),
      ]
    }
  } else if (fact.children) {
    peopleItems = [bi(h, 'Children', 'बच्चे')]
  }

  if (meta?.safeCounts?.length || meta?.safeChildren) {
    peopleItems.push(
      meta.safeCounts?.length === 1 && meta.safeChildren
        ? bi(
            h,
            `Reported safe: ${meta.safeCounts[0]} children`,
            `सुरक्षित बताए गए: ${meta.safeCounts[0]} बच्चे`,
          )
        : meta.safeCounts?.length
          ? bi(h, 'Reported safe: ', 'सुरक्षित बताए गए: ') + meta.safeCounts.join(' / ')
          : bi(h, 'Children reported safe', 'बच्चे सुरक्षित बताए गए'),
    )
  }

  return [...gateItems, ...peopleItems]
}

function buildSourceHazardEvidence(
  fact: Fact,
  meta: SourceMeta | undefined,
  scopedClaims: InjuryClaim[],
  h: boolean,
): string[] {
  const statusChangedLabel =
    fact.statusChanged &&
    !meta?.waterStoppedRising &&
    !meta?.roadCleared &&
    !meta?.trappedResolved &&
    (fact.kind === 'flood'
      ? bi(h, 'Water no longer rising (changed)', 'पानी अब नहीं बढ़ रहा (स्थिति बदली)')
      : bi(h, 'Situation changed', 'स्थिति बदली'))

  const pairs: Array<[unknown, string]> = [
    [fact.rising, bi(h, 'Rising water', 'पानी बढ़ रहा है')],
    [
      meta?.waterStoppedRising,
      bi(h, 'Water no longer rising (changed)', 'पानी अब नहीं बढ़ रहा (स्थिति बदली)'),
    ],
    [meta?.roadCleared, bi(h, 'Road cleared / no longer blocked', 'रास्ता अब खुला (स्थिति बदली)')],
    [meta?.trappedResolved, bi(h, 'Reported no longer trapped', 'फँसे न होने की सूचना (स्थिति बदली)')],
    [statusChangedLabel, statusChangedLabel || ''],
    [meta?.negatedRising, bi(h, 'Water not rising', 'पानी नहीं बढ़ रहा')],
    [fact.trapped, bi(h, 'Possibly stranded', 'फँसे होने की सूचना')],
    [meta?.negatedTrapped, bi(h, 'No one reported trapped', 'कोई फँसा नहीं बताया गया')],
    [fact.blocked, bi(h, 'Road blocked', 'रास्ता बंद')],
    [meta?.negatedBlocked, bi(h, 'Road not blocked', 'रास्ता बंद नहीं')],
    [meta?.negatedFlood, bi(h, 'No flooding reported', 'बाढ़ नहीं बताई गई')],
  ]
  const out = pairs.filter(([flag]) => Boolean(flag)).map(([, label]) => label)

  for (const c of scopedClaims) out.push(formatScopedInjury(c, h))
  if (meta?.injuryReported && !scopedClaims.some((c) => c.status === 'injured')) {
    out.push(bi(h, 'Injury reported', 'घायल / चोट की सूचना'))
  }
  if (fact.noInjuryReport && !scopedClaims.some((c) => c.status === 'none')) {
    out.push(bi(h, 'No reports of injuries', 'चोट की सूचना नहीं'))
  }
  if (fact.needsWater) out.push(bi(h, 'Needs drinking water', 'पीने का पानी चाहिए'))
  if (fact.correction) out.push(bi(h, 'Correction', 'सुधार'))
  if (fact.uncertain) out.push(bi(h, 'Uncertain', 'अनिश्चित'))
  return out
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

  const populated = [
    fact.kind !== 'other' ? labels[fact.kind][+h] : '',
    senders.length > 0 ? bi(h, 'Sender — ', 'भेजने वाला — ') + senders.join(' / ') : '',
    scenes.length > 0 ? bi(h, 'Scene — ', 'घटना — ') + scenes.join(' / ') : '',
    places.length > 0 ? places.join(' · ') : '',
    ...buildGateAndPeopleEvidence(fact, meta, gates, counts, scopedClaims, h),
    dates.length > 0 ? dates.join(' / ') : '',
    meta && meta.temporalRefs.length > 0
      ? bi(h, 'Timeframe: ', 'समय संकेत: ') + meta.temporalRefs.join(', ')
      : '',
    ...buildSourceHazardEvidence(fact, meta, scopedClaims, h),
  ].filter((v): v is string => Boolean(v))

  if (populated.length > 0) {
    populated.push(bi(h, 'Verification status: Unconfirmed', 'पुष्टि स्थिति: अपुष्ट'))
  }
  return populated
}

function formatProximityStep(
  b: Brief,
  role: Role,
  h: boolean,
  recommendedItems: ReturnType<typeof recommended>,
): string {
  if (role === 'here') {
    return bi(
      h,
      'You indicated you are at the scene. Prioritise immediate personal safety and share clear location details.',
      'आपने बताया कि आप घटनास्थल पर हैं। पहले अपनी सुरक्षा सुनिश्चित करें और स्थानीय विवरण स्पष्ट साझा करें।',
    )
  }
  if (role === 'unsure') {
    return bi(
      h,
      'Reporter proximity is uncertain. Confirm whether someone is physically at the scene.',
      'रिपोर्ट करने वाले की स्थिति स्पष्ट नहीं है। पुष्टि करें कि क्या कोई घटनास्थल पर मौजूद है।',
    )
  }
  const hasRegionalShortCode = recommendedItems.some(
    (r) => r.number === '1077' || r.number === '1098',
  )
  const fromPart = b.sender ? bi(h, `from ${b.sender} `, `${b.sender} से `) : ''
  const cityPart = b.scene
    ? bi(h, `while the reported incident is in ${b.scene}.`, `और बताया गया घटनास्थल ${b.scene} में है।`)
    : bi(h, 'and the incident city is still unconfirmed.', 'और घटना का शहर अभी अज्ञात है।')
  let line = bi(
    h,
    `You are helping remotely ${fromPart}${cityPart}`,
    `आप ${fromPart}दूर से मदद कर रहे हैं ${cityPart}`,
  )
  if (hasRegionalShortCode && b.scene) {
    line += bi(
      h,
      ` Regional short codes (such as 1077/1098) may route to your local district instead of ${b.scene} — tell 112 clearly that the incident is in ${b.scene}, or open the official ${b.scene} listing below.`,
      ` 1077/1098 जैसे क्षेत्रीय शॉर्ट कोड दूसरे राज्य से आपके स्थानीय ज़िले से जुड़ सकते हैं — 112 पर "${b.scene}" स्पष्ट बताएँ या नीचे दिए आधिकारिक पोर्टल लिंक का उपयोग करें।`,
    )
  }
  return line
}

function formatHistoricalHazards(b: Brief, h: boolean): string[] {
  if (b.trapped) {
    return [
      b.trappedChildren
        ? bi(
            h,
            'an earlier or outdated report mentioned children were stranded — verify current conditions',
            'पिछले समय या पुराने संदेश में बच्चों के फँसे होने का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)',
          )
        : bi(
            h,
            'an earlier or outdated report mentioned people were stranded — verify current conditions',
            'पिछले समय या पुराने संदेश में लोगों के फँसे होने का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)',
          ),
    ]
  }
  if (b.kind === 'flood') {
    return [
      bi(
        h,
        'an earlier or outdated report mentioned flooding — verify current conditions',
        'पिछले समय या पुराने संदेश में बाढ़ का ज़िक्र था (वर्तमान स्थिति की पुष्टि करें)',
      ),
    ]
  }
  return []
}

function formatLiveTrappedStep(b: Brief, h: boolean): string {
  if (b.trappedCounts.length === 1 && b.trappedChildren) {
    return bi(
      h,
      `${b.trappedCounts[0]} children are reportedly stranded`,
      `${b.trappedCounts[0]} बच्चे फँसे बताए गए हैं`,
    )
  }
  if (b.trappedCounts.length === 1) {
    return bi(
      h,
      `${b.trappedCounts[0]} people are reportedly stranded`,
      `${b.trappedCounts[0]} लोग फँसे बताए गए हैं`,
    )
  }
  if (b.trappedChildren) {
    return bi(h, 'children are reportedly stranded', 'बच्चों के फँसे होने की सूचना है')
  }
  return bi(h, 'people are reportedly stranded', 'लोगों के फँसे होने की सूचना है')
}

function appendLiveWaterAndRoadHazards(b: Brief, h: boolean, reported: string[]) {
  if (!(b.stale && !b.urgent)) {
    if (b.trapped) reported.push(formatLiveTrappedStep(b, h))
    if (b.waterStatusConflict) {
      reported.push(
        isMediaWaterConflict(b)
          ? bi(
              h,
              'one source reports rising water while another reports water stopped rising',
              'एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की सूचना है',
            )
          : bi(
              h,
              'water was earlier reported rising alongside an update that water stopped rising',
              'पहले पानी बढ़ने की बात थी, पर बाद के अपडेट में पानी बढ़ना रुकना बताया गया है',
            ),
      )
    } else if (b.rising) {
      reported.push(bi(h, 'rising water is reported', 'पानी बढ़ रहा है'))
    }
  }

  if (b.blocked && !b.roadStatusConflict) {
    reported.push(bi(h, 'blocked access is reported', 'मुख्य रास्ता बंद बताया गया है'))
  }
  if (b.roadStatusConflict) {
    reported.push(
      bi(
        h,
        'conflicting reports on whether the road is blocked or cleared',
        'रास्ता बंद और खुला होने के विरोधी दावे हैं',
      ),
    )
  } else if (b.roadCleared && !b.blocked) {
    reported.push(bi(h, 'the road is reported no longer blocked', 'रास्ता अब खुला बताया गया है'))
  }
}

function appendInjuryAndNeedsHazards(b: Brief, h: boolean, reported: string[]) {
  if (b.injuryConflict) {
    reported.push(
      bi(
        h,
        'injuries were reported alongside a conflicting no-injury claim',
        'चोट लगने और चोट न होने दोनों के विरोधी दावे हैं',
      ),
    )
  } else if (b.injuryReported && b.noInjuryReport) {
    const oneInjured = b.injuredCounts.length === 1 && b.injuredCounts[0] === '1'
    reported.push(
      oneInjured
        ? bi(
            h,
            'one person was reported injured while no injuries were reported at a separate location',
            'एक व्यक्ति के घायल होने की सूचना है जबकि एक अलग स्थान पर चोट न होने की सूचना है',
          )
        : bi(
            h,
            'injuries were reported while no injuries were reported at a separate location',
            'घायल होने की सूचना है जबकि एक अलग स्थान पर चोट न होने की सूचना है',
          ),
    )
  } else if (b.injuryReported) {
    reported.push(bi(h, 'injuries have been reported', 'घायल होने की सूचना है'))
  }
  if (b.needsWater) reported.push(bi(h, 'drinking water is needed', 'पीने के पानी की ज़रूरत है'))
  if (b.waterStoppedRising && !b.rising) {
    reported.push(bi(h, 'water is reported as no longer rising', 'पानी अब नहीं बढ़ रहा बताया गया है'))
  }
}

function formatReportedHazards(b: Brief, h: boolean): string[] {
  const reported = b.stale && !b.urgent ? formatHistoricalHazards(b, h) : []
  appendLiveWaterAndRoadHazards(b, h, reported)
  appendInjuryAndNeedsHazards(b, h, reported)
  return reported
}

function formatUncertaintyGaps(b: Brief, h: boolean): string {
  const gaps: string[] = []
  if (b.gates.length > 1 && b.gateConflict) {
    const pair = b.gates.map((g) => bi(h, 'Gate ', 'गेट ') + g).join(bi(h, ' vs ', ' या '))
    gaps.push(
      bi(
        h,
        `gate information is uncertain (${pair} — unverified)`,
        `गेट की जानकारी अनिश्चित है (${pair} — अपुष्ट)`,
      ),
    )
  }
  if (b.scenes.length > 1) {
    gaps.push(
      bi(
        h,
        `incident city claims conflict (${b.scenes.join(' vs ')})`,
        `शहर के दावे अलग हैं (${b.scenes.join(' / ')})`,
      ),
    )
  }
  if (b.counts.length > 1) {
    gaps.push(
      bi(
        h,
        `headcounts differ (${b.counts.join(' vs ')})`,
        `प्रभावित संख्या अलग-अलग बताई गई है (${b.counts.join(' / ')})`,
      ),
    )
  }
  const missing = missingDetails(b, h).filter(
    (m) =>
      m !== bi(h, 'confirmed gate', 'सही गेट') &&
      m !== bi(h, 'confirmed incident city', 'घटना का सही शहर') &&
      m !== bi(h, 'confirmed headcount', 'सही संख्या'),
  )
  if (missing.length) {
    gaps.push(bi(h, 'missing details: ', 'अभी अज्ञात जानकारी: ') + missing.join(', '))
  }
  return gaps.length
    ? bi(h, 'State uncertainties and gaps clearly — ', 'अनिश्चितता और अधूरी जानकारी साफ़ बताएँ — ') +
        gaps.join('; ') +
        bi(h, '.', '।')
    : ''
}

/** Generate a context-aware, non-fabricated action plan for the Next steps tab. */
export function actionPlan(
  b: Brief,
  role: Role,
  h: boolean,
  recommendedItems: ReturnType<typeof recommended> = recommended(b),
): string[] {
  const steps = [
    bi(
      h,
      'In immediate danger in India, call 112 now. This prototype cannot place calls or dispatch help.',
      'भारत में तत्काल खतरे के लिए अभी 112 पर कॉल करें। यह प्रोटोटाइप कॉल या सहायता नहीं भेज सकता।',
    ),
    formatProximityStep(b, role, h, recommendedItems),
  ]
  const reported = formatReportedHazards(b, h)
  if (reported.length) {
    steps.push(
      bi(h, 'Share reported (unverified) details: ', 'अपुष्ट रूप से बताई गई स्थिति साझा करें: ') +
        (h ? reported.join(', ') + '।' : enListFormat.format(reported) + '.'),
    )
  } else {
    steps.push(
      b.kind === 'offer'
        ? bi(
            h,
            'Check the organisation’s guidance before donating.',
            'दान के लिए संस्था की वेबसाइट पर निर्देश जाँचें।',
          )
        : bi(
            h,
            'Describe only what was reported, keeping claims attributed and unverified.',
            'जो जानकारी मिली है, वही सटीक स्थान और संदर्भ के साथ साझा करें।',
          ),
    )
  }
  const gapStep = formatUncertaintyGaps(b, h)
  if (gapStep) steps.push(gapStep)
  return steps
}

function appendPrivateGateDetails(
  b: Brief,
  scopedClaims: InjuryClaim[],
  h: boolean,
  out: string[],
) {
  const showLegacyGateList =
    b.gates.length === 1
      ? !scopedClaims.some((c) => c.scopeType === 'gate' && c.scopeValue === b.gates[0])
      : b.gates.length > 1 &&
        (b.gateConflict || !areInjuryClaimsCoveringGates(scopedClaims, b.gates))
  if (!showLegacyGateList) return
  if (b.gates.length === 1) {
    out.push(bi(h, 'Reported gate ', 'बताया गया गेट ') + b.gates[0] + '.')
  } else if (b.originalGate && b.corrected) {
    out.push(
      bi(
        h,
        `Original gate: Gate ${b.originalGate}. Reported alternative: Gate ${b.corrected}.`,
        `मूल गेट: गेट ${b.originalGate}। बाद में बताया गया गेट: गेट ${b.corrected}।`,
      ),
    )
  } else {
    out.push(
      bi(h, 'Reported gates: ', 'बताए गए गेट: ') +
        b.gates.map((g) => bi(h, 'Gate ', 'गेट ') + g).join(' / ') +
        '.',
    )
  }
}

function appendPrivateSiteDetails(b: Brief, h: boolean, out: string[]) {
  if (b.sender) out.push(bi(h, 'Sender location — ', 'संदेश भेजने वाला — ') + b.sender + '.')
  const scopedClaims = b.injuryClaims.filter((c) => c.scopeType !== 'global')
  appendPrivateGateDetails(b, scopedClaims, h, out)
  if (scopedClaims.length > 0) {
    out.push(
      bi(h, 'Reported details by site: ', 'स्थान के अनुसार विवरण: ') +
        scopedClaims.map((c) => formatScopedInjury(c, h)).join('; ') +
        bi(h, '.', '।'),
    )
  }
  const countBoundToSite =
    b.counts.length === 1 && !b.trapped && scopedClaims.some((c) => c.count === b.counts[0])
  if (b.counts.length === 1 && !countBoundToSite) {
    out.push(bi(h, 'Reported count ', 'बताई गई संख्या ') + b.counts[0] + '.')
  }
  if (b.dates.length === 1) out.push(bi(h, 'Original date ', 'मूल तारीख ') + b.dates[0] + '.')
  if (b.places.length) out.push(bi(h, 'Landmark — ', 'पहचान — ') + b.places.join(' / ') + '.')
}

// The shareable draft is built exclusively from controlled labels. Free text is private.
export function draft(
  b: Brief,
  h: boolean,
  privateMode: boolean,
  role: Role,
  site: string,
  extra: string,
): string {
  const out = [bi(h, 'DEMO • Unverified report', 'अभ्यास • अपुष्ट रिपोर्ट')]
  if (privateMode) {
    out.push(
      role === 'remote'
        ? bi(h, 'I am relaying a message.', 'मुझे यह सूचना किसी और से मिली है।')
        : role === 'here'
          ? bi(h, 'I am at the scene.', 'मैं घटनास्थल पर हूँ।')
          : bi(h, 'The source is uncertain.', 'स्रोत की पुष्टि नहीं है।'),
    )
  }
  const city = privateMode || Object.hasOwn(cities, b.scene) ? b.scene : ''
  out.push(
    title(b, h) + ' — ' + (city || bi(h, 'location unknown', 'स्थान की पुष्टि नहीं')) + '.',
    summary(b, h),
  )

  const warnText = warning(b, h)
  if (privateMode) {
    appendPrivateSiteDetails(b, h, out)
    if (warnText) out.push(warnText)
    if (site.trim()) out.push(bi(h, 'My clarification — ', 'मेरी जानकारी — ') + site.trim())
    if (extra.trim()) out.push(extra.trim())
  } else if (b.stale) {
    out.push(
      bi(
        h,
        'Report may be outdated; check current conditions.',
        'संदेश पुराना हो सकता है; वर्तमान स्थिति की पुष्टि करें।',
      ),
    )
  } else if (warnText) {
    out.push(bi(h, 'Some details still need checking.', 'विवरण जाँचना बाकी है।'))
  }
  return out.join(' ')
}
