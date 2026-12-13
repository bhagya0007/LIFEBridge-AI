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

function assignValidatedTextsAndLists(record: Record<string, unknown>, f: Fact) {
  for (const k of texts) {
    const v = record[k]
    if (!safeString(v)) throw Error('Invalid evidence')
    if ((k === 'count' || k === 'gate') && !/^\d{0,4}$/.test(v as string)) {
      throw Error('Invalid number')
    }
    f[k] = (v as string).trim()
  }
  for (const k of lists) {
    const arr = record[k]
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
}

function validateFactEntry(item: unknown, ids: number[], seen: Set<number>): Fact {
  if (!item || typeof item !== 'object') throw Error('Unknown source or category')
  const record = item as Record<string, unknown>
  const { id, kind } = record
  if (
    typeof id !== 'number' ||
    !ids.includes(id) ||
    seen.has(id) ||
    typeof kind !== 'string' ||
    !(types as readonly string[]).includes(kind)
  ) {
    throw Error('Unknown source or category')
  }
  seen.add(id)
  const f = empty(id)
  f.kind = kind as Fact['kind']
  for (const k of flags) {
    if (typeof record[k] !== 'boolean') throw Error('Invalid flag')
    f[k] = record[k]
  }
  assignValidatedTextsAndLists(record, f)
  if (Object.keys(record).some((k) => !Object.hasOwn(f, k))) throw Error('Unexpected key')
  return f
}

/** Strictly validate untrusted JSON model results against expected source IDs and field bounds. */
export function validate(raw: unknown, ids: number[]): Fact[] {
  const expectedIds = [...new Set(ids)]
  if (expectedIds.length !== ids.length || !Array.isArray(raw) || raw.length !== ids.length) {
    throw Error('Missing sources')
  }
  const seen = new Set<number>()
  const validated = raw
    .map((item) => validateFactEntry(item, ids, seen))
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

function createMediaSourceMeta(fact: Fact): SourceMeta {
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
  return {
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
  }
}

function fillMissingModelFields(fact: Fact, local: Fact, meta: SourceMeta) {
  fact.urgent ||= local.urgent
  fact.stale ||= local.stale
  const isSenderOnlyCity = (c: string) => meta.senders.includes(c) && !meta.scenes.includes(c)
  if (isSenderOnlyCity(fact.scene)) fact.scene = ''
  fact.scenes = fact.scenes.filter((c) => !isSenderOnlyCity(c))

  for (const k of ['sender', 'gate', 'count', 'date', 'detail'] as const) {
    if (!fact[k] && local[k]) fact[k] = local[k]
  }
  fact.gates = mergeCandidates(fact.gates, fact.gate, local.gates)
  fact.counts = mergeCandidates(fact.counts, fact.count, local.counts)
  fact.scenes = mergeCandidates(fact.scenes, fact.scene, local.scenes).filter(
    (c) => !isSenderOnlyCity(c),
  )
  fact.dates = mergeCandidates(fact.dates, fact.date, local.dates)
  if (fact.scenes.length > 1) fact.scene = ''

  if (meta.originalGate && meta.alternativeGate) {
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
}

function assembleTextSourceMeta(fact: Fact, text: string): SourceMeta {
  const { fact: local, meta } = analyzeMessage(text, fact.id)
  fillMissingModelFields(fact, local, meta)
  const trappedCounts =
    meta.trappedCounts.length > 0
      ? meta.trappedCounts
      : fact.trapped
        ? fact.counts.filter((c) => !meta.safeCounts.includes(c))
        : []

  return {
    ...meta,
    scenes: fact.scenes,
    senders: fact.sender ? [fact.sender] : meta.senders,
    gates: fact.gates,
    counts: fact.counts,
    trappedCounts,
    trappedChildren: meta.trappedChildren || (fact.trapped && fact.children && !meta.safeChildren),
    injuryReported: meta.injuryReported || fact.kind === 'medical',
    isHistoricalOnly: meta.isHistoricalOnly && !fact.urgent,
    places: fact.detail ? [fact.detail] : meta.places,
    negatedRising: !fact.statusChanged && meta.negatedRising,
  }
}

/** Merge validated model results with safe local checks without overwriting valid Gemini values. */
export function assemble(raw: unknown, messages: string[], ids: number[]) {
  const facts = validate(raw, ids)
  const metas = facts.map((fact) => {
    const text = messages[fact.id - 1]
    return text ? assembleTextSourceMeta(fact, text) : createMediaSourceMeta(fact)
  })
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
