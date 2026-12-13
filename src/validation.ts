import { analyzeMessage, areInjuryClaimsCoveringGates, type InjuryClaim } from './parser.ts'
import {
  empty,
  flags,
  lists,
  texts,
  types,
  combine,
  type Fact,
  type SourceMeta,
  type Attachment,
} from './report.ts'

const safeString = (v: unknown) =>
  typeof v === 'string' &&
  v.length <= 65 &&
  !/[<>:@/\u0000-\u001F\u202a-\u202e\u2066-\u2069]|\d{6}|www\./i.test(v)

const unique = (a: string[]) => [...new Set(a.filter(Boolean))]

/** Strictly validate untrusted JSON model results against expected source IDs and field bounds. */
export function validate(raw: unknown, ids: number[]): Fact[] {
  const expectedIds = [...new Set(ids)]
  if (expectedIds.length !== ids.length || !Array.isArray(raw) || raw.length !== ids.length) {
    throw Error('Missing sources')
  }
  const seen = new Set<number>()
  const validated = raw
    .map((item) => {
      if (
        !item ||
        typeof item !== 'object' ||
        !ids.includes(item.id) ||
        seen.has(item.id) ||
        !types.includes(item.kind)
      ) {
        throw Error('Unknown source or category')
      }
      seen.add(item.id)
      const f = empty(item.id)
      f.kind = item.kind
      for (const k of flags) {
        if (typeof item[k] !== 'boolean') throw Error('Invalid flag')
        f[k] = item[k]
      }
      for (const k of texts) {
        const v = item[k]
        if (!safeString(v)) throw Error('Invalid evidence')
        if ((k === 'count' || k === 'gate') && !/^\d{0,4}$/.test(v as string)) {
          throw Error('Invalid number')
        }
        f[k] = (v as string).trim()
      }
      for (const k of lists) {
        const arr = item[k]
        if (!Array.isArray(arr) || arr.length > 8) throw Error('Invalid evidence')
        const cleaned: string[] = []
        for (const el of arr) {
          if (!safeString(el)) throw Error('Invalid evidence')
          const trimmed = (el as string).trim()
          if (!trimmed) throw Error('Invalid evidence')
          if ((k === 'counts' || k === 'gates') && !/^\d{1,4}$/.test(trimmed)) {
            throw Error('Invalid number')
          }
          if (!cleaned.includes(trimmed)) cleaned.push(trimmed)
        }
        f[k] = cleaned
      }
      if (Object.keys(item).some((k) => !Object.hasOwn(f, k))) throw Error('Unexpected key')
      return f
    })
    .sort((a, b) => a.id - b.id)

  if (seen.size !== expectedIds.length || !expectedIds.every((id) => seen.has(id))) {
    throw Error('Missing sources')
  }
  return validated
}

function mergeCandidates(
  modelArray: string[],
  modelScalar: string,
  localArray: string[],
): string[] {
  const base = modelArray.length > 0 ? modelArray : modelScalar ? [modelScalar] : []
  if (localArray.length > 1) {
    return unique([...localArray, ...base])
  }
  return base.length > 0 ? base : localArray
}

/** Merge validated model results with safe local checks without overwriting valid Gemini values. */
export function assemble(raw: unknown, messages: string[], ids: number[]) {
  const facts = validate(raw, ids)
  const metas: SourceMeta[] = []
  for (const fact of facts) {
    const text = messages[fact.id - 1]
    if (!text) {
      // Media-only sources preserve AI extractions without inventing chronological roles.
      const mediaGates = unique([...fact.gates, fact.gate])
      const mediaGate = mediaGates.length === 1 ? mediaGates[0] : ''
      const mediaInjuryClaims: InjuryClaim[] = []
      if (fact.kind === 'medical') {
        mediaInjuryClaims.push({
          status: 'injured',
          scopeType: mediaGate ? 'gate' : 'global',
          scopeValue: mediaGate,
          count: fact.count,
        })
      }
      if (fact.noInjuryReport) {
        mediaInjuryClaims.push({
          status: 'none',
          scopeType: mediaGate ? 'gate' : 'global',
          scopeValue: mediaGate,
          count: '',
        })
      }
      metas.push({
        id: fact.id,
        isMedia: true,
        scenes: unique([...fact.scenes, fact.scene]),
        senders: unique([fact.sender]),
        gates: mediaGates,
        originalGate: '',
        alternativeGate: '',
        retractedGates: [],
        gateAlternative: fact.uncertain || fact.correction || mediaGates.length > 1,
        counts: unique([...fact.counts, fact.count]),
        trappedCounts: fact.trapped ? unique([...fact.counts, fact.count]) : [],
        safeCounts: [],
        safeChildren: false,
        trappedChildren: fact.trapped && fact.children,
        injuryReported: fact.kind === 'medical',
        injuryClaims: mediaInjuryClaims,
        waterStoppedRising: fact.kind === 'flood' && fact.statusChanged,
        roadCleared: false,
        trappedResolved: false,
        isHistoricalOnly: fact.stale && !fact.urgent,
        hasTextUpdateCue: false,
        places: unique([fact.detail]),
        temporalRefs: [],
        negatedRising: false,
        negatedTrapped: false,
        negatedBlocked: false,
        negatedFlood: false,
      })
      continue
    }

    const { fact: local, meta } = analyzeMessage(text, fact.id)

    fact.urgent ||= local.urgent
    // Never promote a sender-only city to an incident site.
    const isSenderOnlyCity = (c: string) => meta.senders.includes(c) && !meta.scenes.includes(c)
    if (isSenderOnlyCity(fact.scene)) fact.scene = ''
    fact.scenes = fact.scenes.filter((c) => !isSenderOnlyCity(c))

    if (!fact.sender && local.sender) fact.sender = local.sender
    if (!fact.gate && local.gate) fact.gate = local.gate
    if (!fact.count && local.count) fact.count = local.count
    if (!fact.date && local.date) fact.date = local.date
    if (!fact.detail && local.detail) fact.detail = local.detail

    fact.gates = mergeCandidates(fact.gates, fact.gate, local.gates)
    fact.counts = mergeCandidates(fact.counts, fact.count, local.counts)
    fact.scenes = mergeCandidates(fact.scenes, fact.scene, local.scenes).filter(
      (c) => !isSenderOnlyCity(c),
    )
    fact.dates = mergeCandidates(fact.dates, fact.date, local.dates)

    if (fact.scenes.length > 1) fact.scene = ''
    const hasExplicitRole = Boolean(meta.originalGate && meta.alternativeGate)
    if (hasExplicitRole) {
      fact.correction = true
      fact.gates = unique([meta.originalGate, meta.alternativeGate, ...fact.gates])
    }
    const gatesResolvedByInjuryClaims =
      !meta.gateAlternative &&
      fact.gates.length > 1 &&
      areInjuryClaimsCoveringGates(meta.injuryClaims, fact.gates)
    fact.uncertain ||=
      local.uncertain ||
      (fact.gates.length > 1 && !gatesResolvedByInjuryClaims) ||
      fact.counts.length > 1 ||
      fact.scenes.length > 1
    fact.stale ||= local.stale

    metas.push({
      id: fact.id,
      isMedia: false,
      scenes: fact.scenes,
      senders: fact.sender ? [fact.sender] : meta.senders,
      gates: fact.gates,
      originalGate: meta.originalGate,
      alternativeGate: meta.alternativeGate,
      retractedGates: meta.retractedGates,
      gateAlternative: meta.gateAlternative,
      counts: fact.counts,
      trappedCounts:
        meta.trappedCounts.length > 0
          ? meta.trappedCounts
          : fact.trapped
            ? fact.counts.filter((c) => !meta.safeCounts.includes(c))
            : [],
      safeCounts: meta.safeCounts,
      safeChildren: meta.safeChildren,
      trappedChildren:
        meta.trappedChildren || (fact.trapped && fact.children && !meta.safeChildren),
      injuryReported: meta.injuryReported || fact.kind === 'medical',
      injuryClaims: meta.injuryClaims,
      waterStoppedRising: meta.waterStoppedRising,
      roadCleared: meta.roadCleared,
      trappedResolved: meta.trappedResolved,
      isHistoricalOnly: meta.isHistoricalOnly && !fact.urgent,
      hasTextUpdateCue: meta.hasTextUpdateCue,
      places: fact.detail ? [fact.detail] : meta.places,
      temporalRefs: meta.temporalRefs,
      negatedRising: !fact.statusChanged && meta.negatedRising,
      negatedTrapped: meta.negatedTrapped,
      negatedBlocked: meta.negatedBlocked,
      negatedFlood: meta.negatedFlood,
    })
  }
  return combine(facts, messages, metas)
}

export const mime = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/wav',
  'audio/x-wav',
  'audio/mp4',
  'audio/webm',
  'audio/ogg',
]

export function checkFile(file: File): Attachment {
  if (!mime.includes(file.type) || file.size > 4 * 1024 * 1024 || file.size <= 0) {
    throw Error('Unsupported file')
  }
  return { file, kind: file.type.startsWith('audio') ? 'audio' : 'image' }
}

/** Compute deterministic source IDs and manifest labels across text slots (including blanks) and attachments. */
export function buildSourcePlan(messages: string[], files: Attachment[]) {
  const textEntries = messages
    .map((text, index) => ({ id: index + 1, text }))
    .filter((entry) => entry.text.trim().length > 0)
  const mediaEntries = files.map((attachment, index) => ({
    id: messages.length + index + 1,
    attachment,
  }))
  const ids = [...textEntries.map((t) => t.id), ...mediaEntries.map((m) => m.id)]
  return { textEntries, mediaEntries, ids, mediaStart: messages.length + 1 }
}

// Reject mislabeled files before a remote request. This checks container headers, not the entire codec.
export async function inspectMedia(file: File) {
  const item = checkFile(file)
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  const match: Record<string, boolean> = {
    'image/png': header.startsWith('\x89PNG\r\n\x1a\n'),
    'image/jpeg': header.startsWith('\xff\xd8\xff'),
    'image/webp': header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP',
    'audio/ogg': header.startsWith('OggS'),
    'audio/mpeg': header.startsWith('ID3') || (bytes[0] === 255 && (bytes[1] & 224) === 224),
    'audio/wav': header.startsWith('RIFF') && header.slice(8, 12) === 'WAVE',
    'audio/mp4': header.slice(4, 8) === 'ftyp',
    'audio/webm': header.startsWith('\x1a\x45\xdf\xa3'),
  }
  if (!match[file.type === 'audio/x-wav' ? 'audio/wav' : file.type]) {
    throw Error('File type mismatch')
  }
  return item
}
