// Bilingual English and Hindi summaries, warnings, assessments, missing details, and follow-ups.
import {
  bi,
  enListFormat,
  isMediaWaterConflict,
  isSingleCityFloodRelief,
  labels,
  type Brief,
  type Kind,
} from './combine.ts'

export function title(b: Brief, h: boolean): string {
  return b.kind === 'flood' && b.places.includes('School')
    ? bi(h, 'Flooding near a school', 'स्कूल के पास बाढ़')
    : labels[b.kind][+h]
}

function formatHistoricalSummary(b: Brief, h: boolean): string {
  if (b.trapped) {
    return b.trappedChildren
      ? bi(
          h,
          'Past or dated reports mention children were stranded; current conditions remain unconfirmed.',
          'पिछले समय या पुराने संदेश में बच्चों के फँसे होने का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।',
        )
      : bi(
          h,
          'Past or dated reports mention people were stranded; current conditions remain unconfirmed.',
          'पिछले समय या पुराने संदेश में लोगों के फँसे होने का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।',
        )
  }
  if (b.kind === 'flood') {
    return bi(
      h,
      'Past or dated flooding was mentioned; current conditions remain unconfirmed.',
      'पिछले समय या पुरानी तारीख की बाढ़ का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।',
    )
  }
  return bi(
    h,
    'Past or dated report; current conditions remain unconfirmed.',
    'पिछले समय या पुराने संदेश का ज़िक्र है; वर्तमान स्थिति की पुष्टि नहीं हुई है।',
  )
}

const fallbackSummaryMap: Record<Kind, [string, string]> = {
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
}

function appendPrimaryHazardClauses(b: Brief, h: boolean, pos: string[]) {
  if (b.waterStatusConflict) {
    pos.push(
      isMediaWaterConflict(b)
        ? bi(
            h,
            'one source reports rising water while another reports water is no longer rising',
            'एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की बात कही गई है',
          )
        : bi(
            h,
            'water was earlier reported rising, while an update reports water is no longer rising',
            'पहले पानी बढ़ने की बात कही गई थी, जबकि एक अपडेट में पानी बढ़ना रुकने की बात कही गई है',
          ),
    )
  } else if (b.rising) {
    pos.push(bi(h, 'water is rising', 'पानी बढ़ रहा है'))
  }

  if (b.trapped) {
    pos.push(
      b.trappedChildren
        ? bi(h, 'children may be stranded', 'बच्चों के फँसे होने की सूचना है')
        : bi(h, 'people may be stranded', 'लोग फँसे हो सकते हैं'),
    )
  }
  if (b.blocked && !b.roadStatusConflict) {
    pos.push(bi(h, 'the road is blocked', 'रास्ता बंद है'))
  } else if (b.roadStatusConflict) {
    pos.push(
      bi(
        h,
        'conflicting reports on whether the road is blocked or cleared',
        'रास्ता बंद होने और खुलने के परस्पर विरोधी दावे हैं',
      ),
    )
  }
}

function isStandaloneInjuryOnly(b: Brief, posCount: number): boolean {
  if (posCount > 0) return false
  return !(
    b.needsWater ||
    b.waterStoppedRising ||
    b.roadCleared ||
    b.trappedResolved ||
    b.statusChanged ||
    b.negatedTrapped ||
    b.negatedRising ||
    b.negatedBlocked ||
    b.negatedFlood
  )
}

function appendInjurySummaryClauses(b: Brief, h: boolean, pos: string[]): string | undefined {
  if (b.injuryConflict) {
    pos.push(
      bi(
        h,
        'injuries were reported alongside a conflicting no-injury claim',
        'चोट लगने की सूचना है, साथ ही चोट न होने का विरोधी दावा भी है',
      ),
    )
    return undefined
  }
  if (b.injuryReported && b.noInjuryReport) {
    const oneInjured = b.injuredCounts.length === 1 && b.injuredCounts[0] === '1'
    if (isStandaloneInjuryOnly(b, pos.length)) {
      return oneInjured
        ? bi(
            h,
            'One person was reported injured. No injuries were reported at a separate location.',
            'एक व्यक्ति के घायल होने की सूचना है। एक अलग स्थान पर किसी को चोट न होने की सूचना है।',
          )
        : bi(
            h,
            'Injuries were reported. No injuries were reported at a separate location.',
            'घायल होने की सूचना है। एक अलग स्थान पर किसी को चोट न होने की सूचना है।',
          )
    }
    pos.push(
      oneInjured
        ? bi(
            h,
            'one person was reported injured while no injuries were reported at a separate location',
            'एक व्यक्ति के घायल होने की सूचना है और एक अलग स्थान पर चोट न होने की सूचना है',
          )
        : bi(
            h,
            'injuries were reported while no injuries were reported at a separate location',
            'घायल होने की सूचना है और एक अलग स्थान पर चोट न होने की सूचना है',
          ),
    )
    return undefined
  }
  if (b.injuryReported) {
    pos.push(bi(h, 'injuries have been reported', 'घायल होने की सूचना है'))
  } else if (b.noInjuryReport) {
    pos.push(bi(h, 'no injuries have been reported', 'चोट की सूचना नहीं मिली है'))
  }
  return undefined
}

function appendResolvedAndNegatedClauses(b: Brief, h: boolean, obs: string[]) {
  if (b.waterStoppedRising && !b.rising) {
    obs.push(bi(h, 'water is reported as no longer rising', 'पानी अब नहीं बढ़ रहा बताया गया है'))
  }
  if (b.roadCleared && !b.blocked) {
    obs.push(bi(h, 'the road is reported no longer blocked', 'रास्ता अब खुला बताया गया है'))
  }
  if (b.trappedResolved && !b.trapped) {
    obs.push(bi(h, 'people are reported no longer stranded', 'अब कोई फँसा नहीं बताया गया है'))
  }
  if (b.statusChanged && !b.waterStoppedRising && !b.roadCleared && !b.trappedResolved) {
    obs.push(bi(h, 'the situation is reported to have changed', 'स्थिति बदलने की सूचना है'))
  }
  if (b.negatedTrapped) obs.push(bi(h, 'no one is reported trapped', 'कोई फँसा नहीं बताया गया है'))
  if (b.negatedRising) {
    obs.push(bi(h, 'water is not reported to be rising', 'पानी नहीं बढ़ रहा बताया गया है'))
  }
  if (b.negatedBlocked) {
    obs.push(bi(h, 'the road is reported not blocked', 'रास्ता बंद नहीं बताया गया है'))
  }
  if (b.negatedFlood) obs.push(bi(h, 'no flooding is reported', 'बाढ़ नहीं बताई गई है'))
}

function collectSummaryClauses(
  b: Brief,
  h: boolean,
): { pos: string[]; obs: string[]; standalone?: string } {
  const pos: string[] = []
  appendPrimaryHazardClauses(b, h, pos)
  const standalone = appendInjurySummaryClauses(b, h, pos)
  if (standalone) return { pos, obs: [], standalone }
  if (b.needsWater) pos.push(bi(h, 'drinking water is needed', 'पीने के पानी की ज़रूरत है'))
  const obs: string[] = []
  appendResolvedAndNegatedClauses(b, h, obs)
  return { pos, obs }
}

export function summary(b: Brief, h: boolean): string {
  if (b.kinds.length > 1 && !isSingleCityFloodRelief(b.kinds, b.scenes)) {
    return bi(
      h,
      'Several incident types were mentioned. Check each source separately.',
      'अलग-अलग घटनाओं का ज़िक्र है। हर स्रोत जाँचें।',
    )
  }
  if (b.stale && !b.urgent) return formatHistoricalSummary(b, h)

  const { pos, obs, standalone } = collectSummaryClauses(b, h)
  if (standalone) return standalone

  const combined = [...pos, ...obs]
  if (combined.length) {
    if (h) return 'संदेश के अनुसार ' + combined.join(' और ') + '।'
    const verb = pos.length ? 'suggest' : 'state that'
    return `Sources ${verb} ` + enListFormat.format(combined) + '.'
  }
  return fallbackSummaryMap[b.kind][+h]
}

function formatGateConflictWarning(b: Brief, h: boolean): string {
  if (b.originalGate && b.corrected) {
    return bi(
      h,
      `Conflicting gate information. Gate ${b.originalGate} was originally reported. A later message mentions Gate ${b.corrected}. The correct gate remains unverified.`,
      `गेट की जानकारी में विरोधाभास है। पहले गेट ${b.originalGate} बताया गया था। बाद के संदेश में गेट ${b.corrected} का ज़िक्र है। सही गेट की पुष्टि नहीं हुई है।`,
    )
  }
  const list = b.gates.map((g) => bi(h, 'Gate ', 'गेट ') + g).join(bi(h, ' or ', ' या '))
  const tail = b.uncertain
    ? bi(
        h,
        'Sources are uncertain or disagree. The correct gate remains unverified.',
        'स्रोत अनिश्चित या अलग हैं। सही गेट की पुष्टि नहीं हुई है।',
      )
    : bi(
        h,
        'Sources disagree. The correct gate remains unverified.',
        'दोनों संदेश अलग हैं। सही गेट की पुष्टि नहीं हुई है।',
      )
  return `${list}? ${tail}`
}

function formatStaleWarning(b: Brief, h: boolean): string {
  if (b.dates.length) {
    return bi(h, 'Original date supplied. Check the current status.', 'आज की स्थिति की पुष्टि करें।')
  }
  if (b.temporalRefs.length) {
    return bi(
      h,
      `Report may be outdated (${b.temporalRefs.join(', ')}). Check the current status.`,
      `संदेश पुराना हो सकता है (${b.temporalRefs.join(', ')})। वर्तमान स्थिति की पुष्टि करें।`,
    )
  }
  return bi(h, 'Check the current status.', 'वर्तमान स्थिति की पुष्टि करें।')
}

function appendFieldDisagreementWarnings(b: Brief, h: boolean, out: string[]) {
  if (b.scenes.length > 1) {
    out.push(bi(h, 'Locations differ — ', 'अलग-अलग जगहें — ') + b.scenes.join(' / '))
  }
  if (b.gates.length > 1 && b.gateConflict) out.push(formatGateConflictWarning(b, h))
  if (b.counts.length > 1) {
    out.push(bi(h, 'Headcounts differ — ', 'अलग-अलग संख्याएँ — ') + b.counts.join(' / '))
  }
  if (b.dates.length > 1) {
    out.push(bi(h, 'Dates differ — ', 'अलग-अलग तारीखें — ') + b.dates.join(' / '))
  }
  if (b.kinds.length > 1 && !isSingleCityFloodRelief(b.kinds, b.scenes)) {
    out.push(
      b.kinds.map((k) => labels[k][+h]).join(' / ') +
        bi(h, '. Check if these refer to one event.', '। एक ही घटना है या नहीं, जाँचें।'),
    )
  }
}

function appendHazardConflictWarnings(b: Brief, h: boolean, out: string[]) {
  if (b.waterStatusConflict) {
    out.push(
      isMediaWaterConflict(b)
        ? bi(
            h,
            'Water-level reports conflict — one source reports rising water while another reports water is no longer rising.',
            'जल स्तर को लेकर विरोधी दावे हैं — एक स्रोत में पानी बढ़ने और दूसरे में पानी न बढ़ने की बात कही गई है।',
          )
        : bi(
            h,
            'Water-level status changed or conflicts — rising water was reported alongside an update that water is no longer rising.',
            'जल स्तर की जानकारी में बदलाव/विरोधाभास है — पहले पानी बढ़ने और बाद में न बढ़ने की बात कही गई है।',
          ),
    )
  }
  if (b.injuryConflict) {
    out.push(bi(h, 'Sources give conflicting injury claims.', 'चोट को लेकर स्रोतों में विरोधाभास है।'))
  } else if (b.polarityConflict && !b.waterStatusConflict) {
    out.push(
      bi(
        h,
        'Sources conflict on whether hazards are active or absent.',
        'खतरे की स्थिति को लेकर स्रोतों में विरोधाभास है।',
      ),
    )
  }
}

export function warning(b: Brief, h: boolean): string {
  const out: string[] = []
  appendFieldDisagreementWarnings(b, h, out)
  appendHazardConflictWarnings(b, h, out)
  if (b.repeated) {
    out.push(
      bi(h, 'Possible duplicate. Counts were not added.', 'संदेश दोहराया गया है। संख्या जोड़ी नहीं गई।'),
    )
  }
  if (b.stale) out.push(formatStaleWarning(b, h))
  const isolatedUncertain =
    b.uncertain &&
    (!b.gateConflict || b.gates.length <= 1) &&
    b.counts.length <= 1 &&
    b.scenes.length <= 1
  if (isolatedUncertain) {
    out.push(
      bi(
        h,
        'Source expresses uncertainty. Verify details.',
        'स्रोत में अनिश्चितता बताई गई है। विवरण जाँचें।',
      ),
    )
  }
  return out.join(' ')
}

function formatUrgentReason(b: Brief, h: boolean): string {
  const reasons: string[] = []
  if (b.trapped) {
    reasons.push(
      b.trappedChildren
        ? bi(h, 'children possibly stranded', 'बच्चों के फँसे होने की सूचना')
        : bi(h, 'people possibly stranded', 'लोगों के फँसे होने की सूचना'),
    )
  }
  if (b.rising && !b.waterStatusConflict) reasons.push(bi(h, 'rising water', 'पानी बढ़ रहा है'))
  if (b.kinds.includes('collision')) reasons.push(bi(h, 'road accident', 'सड़क दुर्घटना'))
  if (b.kinds.includes('medical')) reasons.push(bi(h, 'medical emergency', 'चिकित्सा आपात स्थिति'))
  if (b.injuryReported && !b.kinds.includes('medical')) {
    reasons.push(bi(h, 'reported injury', 'घायल होने की सूचना'))
  }
  if (b.kinds.includes('missing')) reasons.push(bi(h, 'missing person', 'लापता व्यक्ति'))

  const waterConflictNote = b.waterStatusConflict
    ? isMediaWaterConflict(b)
      ? bi(
          h,
          'Conflicting water-level reports: one source reports rising water and another reports water stopped rising. Current conditions are unconfirmed.',
          'जल स्तर को लेकर विरोधी दावे हैं: एक स्रोत में पानी बढ़ने और दूसरे में पानी बढ़ना रुकने की सूचना है। वर्तमान स्थिति की पुष्टि नहीं हुई है।',
        )
      : bi(
          h,
          'Water was previously reported rising, and a later report says it stopped rising. Current conditions are unconfirmed.',
          'पहले पानी बढ़ने की सूचना थी, और बाद के संदेश में पानी बढ़ना रुकने की बात कही गई है। वर्तमान स्थिति की पुष्टि नहीं हुई है।',
        )
    : ''

  if (reasons.length) {
    const base =
      bi(h, 'Reported triggers: ', 'बताए गए कारण: ') + reasons.join(', ') + bi(h, '.', '।')
    return waterConflictNote ? `${base} ${waterConflictNote}` : base
  }
  return (
    waterConflictNote ||
    bi(h, 'Reported triggers: immediate danger cue.', 'बताए गए कारण: तत्काल खतरे का संकेत।')
  )
}

/** Explain why urgency was flagged or withheld based strictly on extracted evidence. */
export function urgencyReason(b: Brief, h: boolean): string {
  if (b.urgent) return formatUrgentReason(b, h)
  if (b.stale) {
    return bi(
      h,
      'Needs review: report references past or outdated details.',
      'समीक्षा आवश्यक: संदेश पुराना या पिछली तारीख का लगता है।',
    )
  }
  if (b.statusChanged) {
    return bi(
      h,
      'Needs review: situation update reported; verify locally.',
      'समीक्षा आवश्यक: स्थिति बदलने की सूचना है, पुष्टि करें।',
    )
  }
  if (b.kind === 'relief') {
    return bi(
      h,
      'Supply request without an immediate rescue danger claim.',
      'सामग्री की माँग है; तत्काल बचाव आपात स्थिति नहीं बताई गई।',
    )
  }
  if (b.kind === 'offer') {
    return bi(
      h,
      'Offer of assistance, not an emergency alert.',
      'सहायता की पेशकश; कोई आपात खतरा नहीं बताया गया।',
    )
  }
  return bi(
    h,
    'No active emergency trigger reported; verify details.',
    'कोई सक्रिय तत्काल खतरा नहीं मिला; विवरण जाँचें।',
  )
}

function appendMissingPlaceAndCount(b: Brief, h: boolean, missing: string[]) {
  if (b.places.includes('School')) {
    missing.push(bi(h, 'school name or nearby landmark', 'स्कूल का नाम या पास की पहचान'))
  } else if (b.kind === 'relief' && !b.places.includes('Camp')) {
    missing.push(bi(h, 'camp name or locality', 'शिविर या इलाका'))
  } else if (!b.places.length && b.kind !== 'offer') {
    missing.push(bi(h, 'landmark or nearby road', 'सटीक पहचान / सड़क'))
  }
  if (b.counts.length > 1) {
    missing.push(bi(h, 'confirmed headcount', 'सही संख्या'))
  } else if (!b.counts.length && b.kind !== 'offer' && b.kind !== 'relief') {
    missing.push(bi(h, 'number of people affected', 'प्रभावित लोगों की संख्या'))
  }
}

/** List prioritized missing or unconfirmed items to clarify before sharing. */
export function missingDetails(b: Brief, h: boolean): string[] {
  const missing: string[] = []
  if (b.scenes.length > 1) missing.push(bi(h, 'confirmed incident city', 'घटना का सही शहर'))
  else if (!b.scene) missing.push(bi(h, 'incident city or district', 'घटना का शहर या ज़िला'))
  if (b.gates.length > 1 && b.gateConflict) missing.push(bi(h, 'confirmed gate', 'सही गेट'))
  if (b.stale) missing.push(bi(h, 'current live status', 'वर्तमान स्थिति'))
  appendMissingPlaceAndCount(b, h, missing)
  if (!b.dates.length && !b.stale) missing.push(bi(h, 'report time', 'घटना या संदेश का समय'))
  return missing
}

/** Generate the highest-priority follow-up question for the input label. */
export function followUpQuestion(b: Brief, h: boolean): string {
  return followUpQuestions(b, h)[0]
}

function appendPlaceFollowUp(b: Brief, h: boolean, questions: string[]) {
  if (b.places.includes('School')) {
    questions.push(
      bi(
        h,
        'Which school or nearby road/landmark is this?',
        'कौन सा स्कूल है और पास की सड़क या पहचान क्या है?',
      ),
    )
  } else if (b.kind === 'relief') {
    questions.push(
      bi(
        h,
        'Which camp or locality, and what quantity is needed?',
        'शिविर का नाम, इलाका और कितनी सामग्री चाहिए?',
      ),
    )
  } else if (b.kind === 'offer') {
    questions.push(
      bi(
        h,
        'What supplies can you offer and which area can you reach?',
        'कौन सी सामग्री और किस क्षेत्र तक पहुँचा सकते हैं?',
      ),
    )
  } else if (!b.places.length) {
    questions.push(bi(h, 'What is the nearby road or landmark?', 'पास की सड़क या प्रमुख पहचान क्या है?'))
  }
}

/** Generate a prioritized list of context-specific follow-up questions. */
export function followUpQuestions(b: Brief, h: boolean): string[] {
  const questions: string[] = []
  if (b.scenes.length > 1) {
    const pair = b.scenes.join(bi(h, ' or ', ' या '))
    questions.push(
      bi(h, `Which city is the incident actually in (${pair})?`, `घटना किस शहर में हुई (${pair})?`),
    )
  } else if (!b.scene) {
    questions.push(bi(h, 'Which city or district is the incident in?', 'घटना किस शहर या ज़िले में हुई?'))
  }

  if (b.gates.length > 1 && b.gateConflict) {
    const pair = b.gates.map((g) => bi(h, 'Gate ', 'गेट ') + g).join(bi(h, ' or ', ' या '))
    questions.push(bi(h, `Which gate is correct (${pair})?`, `सही गेट कौन सा है (${pair})?`))
  }
  if (b.stale) {
    questions.push(
      bi(
        h,
        'Is this still happening right now? Add current status.',
        'क्या यह स्थिति अभी भी बनी हुई है? ताज़ा स्थिति जोड़ें।',
      ),
    )
  }
  appendPlaceFollowUp(b, h, questions)

  if (b.counts.length > 1) {
    const pair = b.counts.join(bi(h, ' or ', ' या '))
    questions.push(
      bi(
        h,
        `Can you confirm the headcount (${pair})?`,
        `प्रभावित लोगों की सही संख्या क्या है (${pair})?`,
      ),
    )
  }
  if (!b.dates.length && !b.stale) {
    questions.push(
      bi(
        h,
        'What time was the original report sent or observed?',
        'मूल संदेश कब भेजा गया था या घटना कब देखी गई?',
      ),
    )
  }
  if (!questions.length) {
    questions.push(
      bi(h, 'Any time or current status details to add?', 'कोई और समय या स्थिति की जानकारी जोड़ें?'),
    )
  }
  return questions
}
