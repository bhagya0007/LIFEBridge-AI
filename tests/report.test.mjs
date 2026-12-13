import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { AppConfigError, classifyGeminiError, describeGeminiError } from '../src/aiError.ts'
import {
  canUseAppCheckDebug,
  hasCoreFirebaseConfig,
  isGeminiReady,
  isLocalDebugHost,
} from '../src/config.ts'
import {
  actionPlan,
  combine,
  draft,
  empty,
  evidenceItems,
  followUpQuestion,
  followUpQuestions,
  labels,
  localBrief,
  missingDetails,
  recommended,
  resources,
  summary,
  title,
  urgencyReason,
  warning,
} from '../src/report.ts'
import { createAnalysisController, writeClipboard } from '../src/session.ts'
import { assemble, buildSourcePlan, checkFile, inspectMedia, validate } from '../src/validation.ts'
const cases = JSON.parse(
  readFileSync(new URL('./LIFEBridge_Test_Cases.json', import.meta.url), 'utf8'),
).cases
function scenario(n, assertions) {
  const item = cases[n - 1]
  test(item.id + ' ' + item.title, () => assertions(localBrief(item.inputs), item.expected))
}
scenario(1, (b, e) => {
  assert.equal(b.scene, e.incident_city_reported)
  assert.equal(b.sender, e.reporter_city)
  assert.deepEqual(b.gates, ['2'])
  assert.deepEqual(b.counts, [])
  assert.equal(b.urgent, true)
  assert.equal(b.kind, 'flood')
  assert.equal(b.dates.length, 0)
})
scenario(2, (b) => {
  assert.equal(b.scene, '')
  assert.equal(b.sender, 'Ghaziabad')
  assert.ok(b.places.includes('Station Road'))
  assert.ok(!recommended(b).some((r) => r.number === '1098'))
})
scenario(3, (b, e) => {
  assert.deepEqual(b.gates, e.gate_candidates)
  assert.equal(b.corrected, '')
  assert.match(warning(b, true), /गेट 2 या गेट 4/)
})
scenario(4, (b, e) => {
  assert.equal(b.corrected, e.gate_latest_reported)
  assert.equal(b.facts[0].gate, '2')
  assert.ok(b.conflict)
})
scenario(5, (b) => {
  assert.match(warning(b, false), /current status/)
  assert.deepEqual(b.dates, ['3 july 2024'])
})
scenario(6, (b) => {
  assert.ok(b.repeated)
  assert.deepEqual(b.counts, ['2'])
  assert.ok(!summary(b, false).includes('4'))
})
scenario(7, (b, e) => {
  assert.deepEqual(b.counts.map(Number), e.count_candidates)
  assert.ok(b.conflict)
  assert.ok(!b.counts.includes('8'))
})
scenario(8, (b) => {
  assert.equal(b.kind, 'offer')
  assert.equal(b.urgent, false)
  assert.ok(recommended(b).some((r) => r.origin === 'Goonj Rahat'))
})
scenario(9, (b) => {
  assert.equal(b.kind, 'relief')
  assert.ok(b.needsWater)
  assert.ok(summary(b, true).includes('पीने'))
})
scenario(10, (b) => {
  assert.ok(recommended(b).every((r) => resources.includes(r)))
  assert.ok(!draft(b, false, true, 'remote', '', '').includes('UNLISTED'))
})
scenario(11, (b) => {
  assert.equal(b.kind, 'collision')
  assert.ok(b.urgent)
  assert.ok(!/दवा|dawa|dose|medicine/i.test(summary(b, false)))
})
scenario(12, (b) => {
  assert.ok(b.blocked && b.rising && b.noInjuryReport)
  assert.match(summary(b, false), /no injuries have been reported/)
})
test('LB-13 simulated extraction keeps a count attached to its text source', () => {
  const text = { ...empty(1), count: '7', trapped: true }
  const image = { ...empty(2), kind: 'flood' }
  const b = assemble([text, image], ['Seven people are stuck.'], [1, 2])
  assert.equal(b.facts[1].count, '')
  assert.deepEqual(b.counts, ['7'])
})
test('LB-14 simulated reverse-order media results preserve source identity', () => {
  const b = assemble(
    [
      { ...empty(2), gate: '4' },
      { ...empty(1), gate: '2' },
    ],
    [],
    [1, 2],
  )
  assert.deepEqual(b.gates, ['2', '4'])
  assert.equal(b.facts[0].id, 1)
})
test('LB-15 malformed output fails validation, manual rules remain available', () => {
  assert.throws(() => validate({}, [1]))
  assert.equal(localBrief(['flood in Delhi']).scene, 'Delhi')
})
scenario(16, (b, e) => {
  for (const h of [false, true]) {
    const copy = draft(b, h, false, 'remote', '[PRIVATE_ADDRESS]', '[PERSON] [CALLBACK]')
    e.public_excludes.forEach((v) => assert.ok(!copy.includes(v)))
  }
})
test('private clarification never enters the shareable draft', () => {
  const b = localBrief(['I live in Ghaziabad. Flood in Delhi at Gate 2'])
  for (const h of [false, true]) {
    const args = ['remote', 'Example Road', 'Raw note']
    const pub = draft(b, h, false, ...args),
      call = draft(b, h, true, ...args)
    assert.doesNotMatch(pub, /Raw note|Example Road|Ghaziabad|Gate 2/)
    assert.match(call, /Example Road/)
  }
})
test('unapproved strings from model cannot escape to shareable content', () => {
  const b = combine(
    [{ ...empty(1), scene: 'PrivateAddress', detail: 'Personal name', date: 'Private date' }],
    [],
  )
  assert.doesNotMatch(draft(b, false, false, 'remote', '', ''), /Private|Personal/)
})
test('urgent source survives a missed model alert', () =>
  assert.ok(assemble([empty(1)], ['People are trapped'], [1]).urgent))
test('untrusted fields and wrong response IDs are rejected', () => {
  for (const raw of [
    { id: 2 },
    { gate: 'five' },
    { count: '-2' },
    { date: 'http://untrusted' },
    { scene: '<style>' },
    { sender: '123456789' },
    { kind: 'unlisted' },
    { urgent: 'true' },
    { phone: 'non-directory' },
  ]) {
    assert.throws(() => validate([{ ...empty(1), ...raw }], [1]))
  }
  assert.throws(() => validate([empty(1), empty(1)], [1, 2]))
  assert.throws(() => validate([], [1]))
})
test('conflicting cities suppress local recommendations', () => {
  const b = localBrief(['Flood in Delhi', 'Flood in Ghaziabad with children'])
  assert.ok(b.conflict && b.scene === '')
  assert.ok(!recommended(b).some((r) => ['1077', '1098'].includes(r.number)))
})
test('no contacts come from arbitrary links or generated digits', () => {
  const directory = resources.map((r) => new URL(r.url).hostname)
  assert.deepEqual(directory, [
    'www.mha.gov.in',
    'sachet.ndma.gov.in',
    'ifc.delhi.gov.in',
    'ghaziabad.nic.in',
    'goonj.org',
  ])
  assert.ok(resources.every((r) => r.url.startsWith('https://')))
  assert.deepEqual(resources.map((r) => r.number).filter(Boolean), ['112', '1077', '1098'])
})
test('Delhi flood points to the Delhi listing; Ghaziabad flood does not', () => {
  const includesDelhi = (b) => recommended(b).some((r) => r.number === '1077')
  assert.ok(includesDelhi(localBrief(['Flood in Delhi'])))
  assert.ok(!includesDelhi(localBrief(['Flood in Ghaziabad'])))
})
test('reporting city alone never becomes the reported scene', () => {
  const b = assemble(
    [{ ...empty(1), scene: 'Ghaziabad' }],
    ['I live in Ghaziabad. I received a forward.'],
    [1],
  )
  assert.equal(b.scene, '')
})
test('no headcount inferred from gate numbers', () => {
  const b = localBrief(['Gate 4 near school, children stranded.'])
  assert.deepEqual(b.counts, [])
  assert.deepEqual(b.gates, ['4'])
})
test('local and Hindi titles are available for each incident type', () => {
  for (const kind of Object.keys(labels)) {
    const b = combine([{ ...empty(1), kind }], [])
    for (const h of [false, true]) {
      assert.ok(title(b, h).length)
      assert.ok(summary(b, h).length)
    }
  }
})
test('separate reports do not turn into a claim about trapped children', () => {
  const b = localBrief(['Children play nearby', 'A visitor is stranded.'])
  assert.doesNotMatch(summary(b, false), /children may be stranded/)
})
test('basic English negation does not flag people as stranded', () =>
  assert.equal(localBrief(['No one is trapped']).trapped, false))
test('unsupported, empty and oversized attachments fail locally', () => {
  for (const f of [
    { type: 'text/html', size: 20 },
    { type: 'image/jpeg', size: 0 },
    { type: 'audio/mpeg', size: 4194305 },
  ])
    assert.throws(() => checkFile(f))
})
test('media container mismatch blocked before inference', async () => {
  await assert.rejects(() => inspectMedia(new File(['fake'], 'fake.png', { type: 'image/png' })))
  const jpg = new File([Uint8Array.of(255, 216, 255, 210)], 'sample.jpg', { type: 'image/jpeg' })
  assert.equal((await inspectMedia(jpg)).kind, 'image')
})
test('clarifications and repeated claims never override the reported site', () => {
  const b = localBrief(['Flood in Delhi', 'Flood in Delhi'])
  assert.equal(b.scene, 'Delhi')
  assert.ok(b.repeated)
  assert.equal(b.conflict, false)
})
test('no in-app persistence or HTML injection sinks in the reporting path', () => {
  const srcFiles = readdirSync(new URL('../src', import.meta.url)).filter(
    (name) => (name.endsWith('.ts') || name.endsWith('.tsx')) && name !== 'quality.ts',
  )
  assert.ok(srcFiles.length >= 11)
  for (const filename of srcFiles) {
    const code = readFileSync(new URL('../src/' + filename, import.meta.url), 'utf8')
    assert.doesNotMatch(
      code,
      /localStorage|sessionStorage|dangerouslySetInnerHTML|eval\(|VITE_GEMINI_API_KEY|console\.log/,
    )
  }
})

test('regression: English, Hindi, and Hinglish hazard negation does not trigger false alarms', () => {
  const en = localBrief(['No one is trapped and the water is not rising.'])
  assert.equal(en.rising, false)
  assert.equal(en.trapped, false)
  assert.equal(en.urgent, false)
  assert.doesNotMatch(summary(en, false), /water is rising|may be stranded/i)

  const hi = localBrief(['पानी नहीं बढ़ रहा है। कोई नहीं फँसा है।'])
  assert.equal(hi.rising, false)
  assert.equal(hi.trapped, false)
  assert.equal(hi.urgent, false)
  assert.match(summary(hi, true), /कोई फँसा नहीं|पानी नहीं बढ़ रहा/)

  const road = localBrief(['The road is not blocked.'])
  assert.equal(road.blocked, false)
  assert.equal(road.urgent, false)
  assert.match(summary(road, false), /not blocked/)
})

test('regression: changed status preserves de-escalation without claiming active rising water', () => {
  const b = localBrief(['Water is no longer rising.'])
  assert.equal(b.rising, false)
  assert.equal(b.urgent, false)
  assert.equal(b.statusChanged, true)
  assert.match(summary(b, false), /no longer rising/i)
  assert.ok(
    evidenceItems(b.facts[0], b.metas[0], false).some((item) => /no longer rising/i.test(item)),
  )

  const hinglish = localBrief(['Ab paani kam ho raha hai, koi phansa nahi hai.'])
  assert.equal(hinglish.rising, false)
  assert.equal(hinglish.trapped, false)
  assert.equal(hinglish.statusChanged, true)
})

test('regression: single message with conflicting gates and uncertainty preserves both candidates', () => {
  const b = localBrief(['Three children are trapped near the school. Gate 2 or Gate 4, unsure.'])
  assert.deepEqual(b.gates, ['2', '4'])
  assert.deepEqual(b.counts, ['3'])
  assert.equal(b.trapped, true)
  assert.equal(b.children, true)
  assert.equal(b.urgent, true)
  assert.equal(b.uncertain, true)
  assert.equal(b.conflict, true)
  assert.match(warning(b, false), /Gate 2 or Gate 4.*uncertain/i)
  assert.ok(evidenceItems(b.facts[0], b.metas[0], false).includes('Gate 2 / 4'))
})

test('regression: water supply request with negated flooding stays relief, not flood', () => {
  const b = localBrief(['Paani ki bottles chahiye, flood nahi hai.'])
  assert.equal(b.kind, 'relief')
  assert.equal(b.needsWater, true)
  assert.equal(b.rising, false)
  assert.equal(b.urgent, false)
  assert.match(summary(b, false), /drinking water is needed/i)
  assert.match(summary(b, false), /no flooding/i)
  assert.ok(recommended(b).some((r) => r.origin === 'Goonj Rahat'))
  assert.ok(!recommended(b).some((r) => r.origin === 'NDMA Sachet'))
})

test('regression: yesterday and old alert markers flag potentially outdated reports', () => {
  const b = localBrief(['Yesterday the water rose near the school. This is an old alert.'])
  assert.equal(b.kind, 'flood')
  assert.equal(b.rising, false)
  assert.equal(b.urgent, false)
  assert.equal(b.stale, true)
  assert.match(warning(b, false), /outdated|current status/i)
  assert.match(followUpQuestion(b, false), /city|district/i)

  const staleOnly = localBrief(['Yesterday the water rose in Delhi. This is an old alert.'])
  assert.match(followUpQuestion(staleOnly, false), /still happening|current status/i)
})

test('unseen scenarios: Hinglish paraphrasing, do-guard, and conflicting cities within one message', () => {
  const h = localBrief([
    'Main Delhi se bol raha hoon, Noida mein baadh aa gayi hai, do log phanse hain.',
  ])
  assert.equal(h.sender, 'Delhi')
  assert.equal(h.scene, 'Noida')
  assert.deepEqual(h.counts, ['2'])
  assert.equal(h.kind, 'flood')
  assert.equal(h.trapped, true)

  const englishDo = localBrief(['Do people need drinking water at the camp?'])
  assert.deepEqual(englishDo.counts, [])
  assert.equal(englishDo.kind, 'relief')
  assert.equal(englishDo.needsWater, true)

  const twoCities = localBrief(['Water is rising in Delhi or Noida, unsure which area.'])
  assert.deepEqual(twoCities.scenes, ['Delhi', 'Noida'])
  assert.equal(twoCities.scene, '')
  assert.equal(twoCities.conflict, true)
  assert.match(warning(twoCities, false), /Delhi \/ Noida/)
  assert.match(followUpQuestion(twoCities, false), /Delhi or Noida/)
  assert.ok(!recommended(twoCities).some((r) => r.number === '1077'))
})

test('unseen scenarios: ambiguous headcounts and inline gate negation', () => {
  const range = localBrief(['3 or 5 people are stranded near the bridge.'])
  assert.deepEqual(range.counts, ['3', '5'])
  assert.equal(range.conflict, true)
  assert.ok(!range.counts.includes('8'))
  assert.match(warning(range, false), /3 \/ 5/)

  const hiRange = localBrief(['दो या तीन बच्चे गेट 4 पर फँसे हैं।'])
  assert.deepEqual(hiRange.counts, ['2', '3'])
  assert.deepEqual(hiRange.gates, ['4'])
  assert.equal(hiRange.children, true)

  const gateNeg = localBrief(['Gate 2 not Gate 4 near the school.'])
  assert.deepEqual(gateNeg.gates, ['2'])
  assert.equal(gateNeg.corrected, '2')
})

test('unseen scenarios: contradictory claims across sources stay visible without overwriting', () => {
  const conflict = localBrief(['Water is rising near the school.', 'Water is not rising now.'])
  assert.equal(conflict.conflict, true)
  assert.equal(conflict.polarityConflict, true)
  assert.match(warning(conflict, false), /conflict/i)
  assert.ok(evidenceItems(conflict.facts[0], conflict.metas[0], false).includes('Rising water'))
  assert.ok(evidenceItems(conflict.facts[1], conflict.metas[1], false).includes('Water not rising'))

  const escalation = localBrief(['Yesterday water rose, today water is rising again in Delhi.'])
  assert.equal(escalation.rising, true)
  assert.equal(escalation.urgent, true)
})

test('unseen scenarios: empty, whitespace, and punctuation-only inputs fail safely', () => {
  for (const msgs of [[], [''], ['   \n\t  '], ['... । !!!']]) {
    const b = localBrief(msgs)
    assert.equal(b.kind, 'other')
    assert.equal(b.urgent, false)
    assert.equal(b.scene, '')
    assert.equal(b.sender, '')
    assert.deepEqual(b.gates, [])
    assert.deepEqual(b.counts, [])
    assert.equal(b.conflict, false)
    assert.match(summary(b, false), /Review the sources/)
  }
})

test('actionable reporting prioritizes missing location, explains urgency, and protects shareable privacy', () => {
  const noScene = localBrief([
    'Three children are trapped near the school. Gate 2 or Gate 4, unsure.',
  ])
  assert.equal(missingDetails(noScene, false)[0], 'incident city or district')
  assert.match(urgencyReason(noScene, false), /children possibly stranded/)

  const withScene = localBrief([
    'Main Ghaziabad mein hoon. Water is rising in Delhi at Gate 2 near school.',
  ])
  assert.match(followUpQuestion(withScene, false), /school or nearby road/i)
  assert.match(urgencyReason(withScene, false), /rising water/i)

  const pub = draft(withScene, false, false, 'remote', 'Private Road 9', 'Caller 9999999999')
  assert.doesNotMatch(pub, /Ghaziabad|Gate 2|Private Road 9|9999999999/)
})

test('valid Gemini extractions are never overwritten by local fallback rules', () => {
  const modelFact = {
    ...empty(1),
    kind: 'relief',
    scene: 'Delhi',
    gate: '4',
    count: '6',
    needsWater: true,
    urgent: false,
    correction: true,
  }
  const b = assemble(
    [modelFact],
    ['Pehle gate 2 tha par ab gate 4 par 3 log paani maang rahe hain, flood nahi hai'],
    [1],
  )
  assert.equal(b.kind, 'relief')
  assert.equal(b.scene, 'Delhi')
  assert.equal(b.facts[0].gate, '4')
  assert.equal(b.facts[0].count, '6')
  assert.deepEqual(b.gates, ['4'])
  assert.deepEqual(b.counts, ['6'])
  assert.equal(b.urgent, false)

  const negatedModel = { ...empty(1), urgent: false }
  const safeNeg = assemble([negatedModel], ['No one is trapped and the water is not rising.'], [1])
  assert.equal(safeNeg.urgent, false)
  assert.equal(safeNeg.rising, false)
  assert.equal(safeNeg.trapped, false)

  assert.throws(() => validate([{ ...empty(1), stale: 'yes' }], [1]))
  assert.throws(() => validate([{ ...empty(1), scene: 'https://bad.example' }], [1]))
})

test('corrupt container headers are rejected across image and audio types', async () => {
  const badWebp = new File(['RIFFxxxxPNG!'], 'bad.webp', { type: 'image/webp' })
  await assert.rejects(() => inspectMedia(badWebp))

  const badWav = new File(['RIFFxxxxMP3!'], 'bad.wav', { type: 'audio/x-wav' })
  await assert.rejects(() => inspectMedia(badWav))

  const validPng = new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'ok.png', {
    type: 'image/png',
  })
  assert.equal((await inspectMedia(validPng)).kind, 'image')
})

test('dev vs production App Check and Firebase readiness rules enforce environment boundaries', () => {
  const core = {
    VITE_FIREBASE_API_KEY: 'test-api-key',
    VITE_FIREBASE_APP_ID: '1:123:web:abc',
    VITE_FIREBASE_PROJECT_ID: 'demo-proj',
    VITE_GEMINI_MODEL: 'gemini-3.5-flash-lite',
    VITE_RECAPTCHA_SITE_KEY: '',
  }

  assert.equal(hasCoreFirebaseConfig(core), true)
  assert.equal(hasCoreFirebaseConfig({ ...core, VITE_FIREBASE_API_KEY: '' }), false)
  assert.equal(hasCoreFirebaseConfig({ ...core, VITE_GEMINI_MODEL: '' }), false)

  assert.equal(isLocalDebugHost('localhost'), true)
  assert.equal(isLocalDebugHost('127.0.0.1'), true)
  assert.equal(isLocalDebugHost('example.com'), false)

  // Dev mode on localhost with explicit VITE_APPCHECK_DEBUG=true enables readiness without a reCAPTCHA key.
  assert.equal(
    canUseAppCheckDebug({ ...core, VITE_APPCHECK_DEBUG: 'true' }, true, 'localhost'),
    true,
  )
  assert.equal(
    canUseAppCheckDebug({ ...core, VITE_APPCHECK_DEBUG: 'true' }, true, '127.0.0.1'),
    true,
  )
  assert.equal(isGeminiReady({ ...core, VITE_APPCHECK_DEBUG: 'true' }, true, 'localhost'), true)

  // Non-local hosts or missing debug flag cannot enable debug App Check.
  assert.equal(
    canUseAppCheckDebug({ ...core, VITE_APPCHECK_DEBUG: 'true' }, true, '192.168.1.5'),
    false,
  )
  assert.equal(isGeminiReady({ ...core, VITE_APPCHECK_DEBUG: 'true' }, true, '192.168.1.5'), false)
  assert.equal(isGeminiReady(core, true, 'localhost'), false)

  // Production never enables debug mode and always requires VITE_RECAPTCHA_SITE_KEY.
  assert.equal(
    canUseAppCheckDebug({ ...core, VITE_APPCHECK_DEBUG: 'true' }, false, 'localhost'),
    false,
  )
  assert.equal(isGeminiReady({ ...core, VITE_APPCHECK_DEBUG: 'true' }, false, 'localhost'), false)
  assert.equal(
    isGeminiReady(
      { ...core, VITE_RECAPTCHA_SITE_KEY: 'site-key', VITE_APPCHECK_DEBUG: 'true' },
      false,
      'example.com',
    ),
    true,
  )

  // Portable builds always disable remote Gemini and App Check debug mode.
  assert.equal(
    canUseAppCheckDebug(
      { ...core, MODE: 'portable', VITE_APPCHECK_DEBUG: 'true' },
      true,
      'localhost',
    ),
    false,
  )
  assert.equal(
    isGeminiReady(
      { ...core, MODE: 'portable', VITE_RECAPTCHA_SITE_KEY: 'site-key' },
      true,
      'localhost',
    ),
    false,
  )
})

test('Gemini and App Check error classifier maps all failure modes safely without leaking secrets', () => {
  const secretToken = 'SECRET_DEBUG_UUID_12345'
  const cases = [
    ['config', { code: 'ai/no-api-key', message: `Missing key ${secretToken}` }],
    [
      'appcheck',
      {
        code: 'appCheck/fetch-status-error',
        customData: { httpStatus: 403 },
        message: secretToken,
      },
    ],
    ['appcheck', { code: 'appCheck/initial-throttle', customData: { httpStatus: 403 } }],
    ['model', { code: 'ai/api-not-enabled', customErrorData: { status: 403 } }],
    [
      'model',
      { code: 'ai/fetch-error', customErrorData: { status: 404 }, message: 'Model not found' },
    ],
    ['network', { code: 'appCheck/fetch-network-error' }],
    ['network', new TypeError('Failed to fetch'), false],
    ['timeout', new DOMException('Timeout has expired.', 'AbortError')],
    ['timeout', { code: 'appCheck/exchange-timeout' }],
    [
      'quota',
      { code: 'ai/fetch-error', customErrorData: { status: 429 }, message: 'RESOURCE_EXHAUSTED' },
    ],
    ['response', new SyntaxError('Unexpected token')],
    ['response', Error('Invalid evidence')],
    ['media', Error('File type mismatch')],
  ]

  for (const [expectedKind, err, online = true] of cases) {
    const kind = classifyGeminiError(err, online)
    assert.equal(kind, expectedKind)
    for (const h of [false, true]) {
      const msg = describeGeminiError(kind, h)
      assert.ok(msg.length > 10)
      assert.ok(!msg.includes(secretToken))
    }
  }

  assert.equal(classifyGeminiError(new AppConfigError('appcheck', secretToken)), 'appcheck')
})

test('gitignore covers local env files and gemini module contains no hardcoded debug token', () => {
  const gitignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8')
  assert.match(gitignore, /^\.env\*$/m)
  assert.match(gitignore, /^!\.env\.example$/m)

  const geminiCode = readFileSync(new URL('../src/gemini.ts', import.meta.url), 'utf8')
  assert.match(geminiCode, /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*true/)
  assert.doesNotMatch(geminiCode, /FIREBASE_APPCHECK_DEBUG_TOKEN\s*=\s*['"][0-9a-f-]{8,}/i)
})

test('Phase 3.2: single-message Gate 3 vs Gate 5 preserves both claims, privacy, and context-aware action plan', () => {
  const msg =
    'I am currently in Ghaziabad. I received a message from a school in Delhi saying that five children are stranded near Gate 3 due to rising floodwater. The main road is blocked. Another message says Gate 5 instead of Gate 3.'
  const b = localBrief([msg])

  assert.equal(b.sender, 'Ghaziabad')
  assert.equal(b.scene, 'Delhi')
  assert.deepEqual(b.gates, ['3', '5'])
  assert.equal(b.originalGate, '3')
  assert.equal(b.corrected, '5')
  assert.deepEqual(b.counts, ['5'])
  assert.equal(b.rising, true)
  assert.equal(b.trapped, true)
  assert.equal(b.blocked, true)
  assert.equal(b.conflict, true)
  assert.equal(b.uncertain, true)

  assert.match(
    warning(b, false),
    /Conflicting gate information\. Gate 3 was originally reported\. A later message mentions Gate 5\. The correct gate remains unverified\./,
  )

  const ev = evidenceItems(b.facts[0], b.metas[0], false)
  assert.ok(ev.includes('Original gate: Gate 3'))
  assert.ok(ev.includes('Reported alternative: Gate 5'))
  assert.ok(ev.includes('Affected people: 5 children'))
  assert.ok(ev.includes('Verification status: Unconfirmed'))

  const qs = followUpQuestions(b, false)
  assert.ok(qs.some((q) => /Gate 3 or Gate 5/i.test(q)))
  assert.ok(qs.some((q) => /school/i.test(q) && /landmark|road/i.test(q)))
  assert.ok(qs.some((q) => /time/i.test(q)))

  const plan = actionPlan(b, 'remote', false).join(' ')
  assert.match(plan, /112/)
  assert.match(plan, /helping remotely from Ghaziabad/i)
  assert.match(plan, /incident is in Delhi/i)
  assert.match(plan, /short codes.*may route to your local district/i)
  assert.match(plan, /5 children are reportedly stranded/i)
  assert.match(plan, /rising water.*blocked access/i)
  assert.match(plan, /gate information is uncertain/i)
  assert.match(plan, /school name.*report time/i)

  const priv = draft(b, false, true, 'remote', 'Near DPS', '')
  assert.match(priv, /Original gate: Gate 3/)
  assert.match(priv, /Reported alternative: Gate 5/)
  assert.match(priv, /Near DPS/)

  const pub = draft(b, false, false, 'remote', 'Near DPS', 'Caller 9811000000')
  assert.doesNotMatch(pub, /Ghaziabad|Gate 3|Gate 5|Near DPS|9811000000|School/)
})

test('Phase 3.2: simulated Gemini response returning only Gate 5 preserves Gate 3 from source text', () => {
  const msg =
    'I am currently in Ghaziabad. I received a message from a school in Delhi saying that five children are stranded near Gate 3 due to rising floodwater. The main road is blocked. Another message says Gate 5 instead of Gate 3.'
  for (const gatesField of [['5'], []]) {
    const modelFact = {
      ...empty(1),
      kind: 'flood',
      sender: 'Ghaziabad',
      scene: 'Delhi',
      gate: '5',
      gates: gatesField,
      count: '5',
      detail: 'School',
      urgent: true,
      correction: true,
      children: true,
      rising: true,
      trapped: true,
      blocked: true,
      uncertain: true,
    }
    const b = assemble([modelFact], [msg], [1])
    assert.deepEqual(b.gates, ['3', '5'])
    assert.equal(b.originalGate, '3')
    assert.equal(b.corrected, '5')
    assert.equal(b.conflict, true)
    assert.match(warning(b, false), /Gate 3 was originally reported.*Gate 5.*unverified/)
    assert.ok(evidenceItems(b.facts[0], b.metas[0], false).includes('Original gate: Gate 3'))
    assert.ok(evidenceItems(b.facts[0], b.metas[0], false).includes('Reported alternative: Gate 5'))
    assert.match(draft(b, false, true, 'remote', '', ''), /Gate 3.*Gate 5/)
  }
})

test('Phase 3.2: Hindi and Hinglish gate corrections and explicit vs pure conflicts', () => {
  const hi = localBrief(['पहले संदेश में गेट 3 लिखा है। दूसरे संदेश में गेट 3 की जगह गेट 5 बताया गया है।'])
  assert.deepEqual(hi.gates, ['3', '5'])
  assert.equal(hi.originalGate, '3')
  assert.equal(hi.corrected, '5')
  assert.match(warning(hi, true), /पहले गेट 3.*गेट 5.*पुष्टि नहीं हुई/)

  const hinglish = localBrief([
    'Pehle message mein Gate 3 likha tha, dusre message mein Gate 5 bataya hai.',
  ])
  assert.deepEqual(hinglish.gates, ['3', '5'])
  assert.equal(hinglish.conflict, true)
  assert.equal(hinglish.uncertain, true)

  const pureConflict = localBrief(['Children at Gate 3. Another message mentions Gate 5.'])
  assert.deepEqual(pureConflict.gates, ['3', '5'])
  assert.equal(pureConflict.corrected, '')
  assert.equal(pureConflict.conflict, true)
  assert.match(warning(pureConflict, false), /Gate 3 or Gate 5.*unverified/i)
})

test('Phase 3.2: multi-city candidates, non-summing headcounts, media disagreement, and historical + active danger', () => {
  const multi = localBrief(['4 or 7 people stranded in Delhi or Noida.'])
  assert.deepEqual(multi.counts, ['4', '7'])
  assert.ok(!multi.counts.includes('11'))
  assert.deepEqual(multi.scenes, ['Delhi', 'Noida'])
  assert.equal(multi.scene, '')
  assert.ok(!recommended(multi).some((r) => r.number === '1077'))

  // Gemini text + media disagreement preserves both sources without overwriting valid AI counts.
  const textClaim = {
    ...empty(1),
    kind: 'flood',
    scene: 'Delhi',
    gate: '3',
    gates: ['3'],
    count: '4',
    counts: ['4'],
    rising: true,
    urgent: true,
  }
  const imageClaim = {
    ...empty(2),
    kind: 'flood',
    scene: 'Delhi',
    gate: '5',
    gates: ['5'],
    count: '7',
    counts: ['7'],
    uncertain: true,
  }
  const mixed = assemble([textClaim, imageClaim], ['Flood near Gate 3 in Delhi.'], [1, 2])
  assert.deepEqual(mixed.gates, ['3', '5'])
  assert.deepEqual(mixed.counts, ['4', '7'])
  assert.equal(mixed.conflict, true)
  assert.equal(mixed.facts[1].id, 2)

  // Historical report alongside active current danger preserves both staleness warning and urgency.
  const histPlusActive = localBrief([
    'Yesterday floodwater entered Gate 3. Right now water is rising again and 3 children are stranded at Gate 5.',
  ])
  assert.equal(histPlusActive.stale, true)
  assert.equal(histPlusActive.rising, true)
  assert.equal(histPlusActive.trapped, true)
  assert.equal(histPlusActive.urgent, true)
  assert.deepEqual(histPlusActive.gates, ['3', '5'])
  assert.match(warning(histPlusActive, false), /current status/i)
})

test('Phase 3.2: malformed multi-candidate AI responses are rejected by validate', () => {
  for (const bad of [
    { gates: '3' },
    { gates: ['five'] },
    { counts: ['-1'] },
    { gates: [''] },
    { gates: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] },
    { scenes: ['https://untrusted.example'] },
    { dates: ['<script>alert(1)</script>'] },
    { scenes: ['9811000000'] },
  ]) {
    assert.throws(() => validate([{ ...empty(1), ...bad }], [1]))
  }

  // Sender-only city returned in scenes array is still stripped by assemble.
  const senderSpoof = assemble(
    [{ ...empty(1), scene: 'Ghaziabad', scenes: ['Ghaziabad', 'Delhi'] }],
    ['I am currently in Ghaziabad. Flooding in Delhi.'],
    [1],
  )
  assert.deepEqual(senderSpoof.scenes, ['Delhi'])
  assert.equal(senderSpoof.scene, 'Delhi')
})

test('Phase 3.3: gate chronology never reverses across Gemini scalar/array variations', () => {
  const msg =
    'I am currently in Ghaziabad. I received a message from a school in Delhi saying that five children are stranded near Gate 3 due to rising floodwater. The main road is blocked. Another message says Gate 5 instead of Gate 3.'

  const variations = [
    { gate: '3', gates: ['5', '3'], correction: true, uncertain: true },
    { gate: '3', gates: ['3', '5'], correction: true, uncertain: true },
    { gate: '5', gates: ['5', '3'], correction: true, uncertain: true },
    { gate: '5', gates: ['3', '5'], correction: true, uncertain: false },
    { gate: '', gates: ['5', '3'], correction: true, uncertain: true },
    { gate: '3', gates: [], correction: true, uncertain: true },
    { gate: '5', gates: ['5'], correction: false, uncertain: true },
    { gate: '', gates: [], correction: false, uncertain: false },
  ]

  for (const v of variations) {
    const modelFact = {
      ...empty(1),
      kind: 'flood',
      sender: 'Ghaziabad',
      scene: 'Delhi',
      count: '5',
      counts: ['5'],
      detail: 'School',
      urgent: true,
      children: true,
      rising: true,
      trapped: true,
      blocked: true,
      ...v,
    }
    const b = assemble([modelFact], [msg], [1])
    assert.equal(b.sender, 'Ghaziabad')
    assert.equal(b.scene, 'Delhi')
    assert.deepEqual(b.counts, ['5'])
    assert.equal(b.rising, true)
    assert.equal(b.blocked, true)
    assert.equal(b.originalGate, '3')
    assert.equal(b.corrected, '5')
    assert.equal(b.conflict, true)
    assert.ok(b.gates.includes('3') && b.gates.includes('5'))

    assert.match(warning(b, false), /Gate 3 was originally reported.*Gate 5.*unverified/)
    assert.match(warning(b, true), /पहले गेट 3.*गेट 5.*पुष्टि नहीं हुई/)

    const evEn = evidenceItems(b.facts[0], b.metas[0], false)
    assert.ok(evEn.includes('Original gate: Gate 3'))
    assert.ok(evEn.includes('Reported alternative: Gate 5'))
    assert.ok(evEn.includes('Verification status: Unconfirmed'))

    const evHi = evidenceItems(b.facts[0], b.metas[0], true)
    assert.ok(evHi.includes('मूल गेट: गेट 3'))
    assert.ok(evHi.includes('बाद में बताया गया गेट: गेट 5'))

    const privEn = draft(b, false, true, 'remote', 'Private landmark', '')
    assert.match(privEn, /Original gate: Gate 3.*Reported alternative: Gate 5/)
    const pubEn = draft(b, false, false, 'remote', 'Private landmark', 'Raw note')
    assert.doesNotMatch(pubEn, /Ghaziabad|Gate 3|Gate 5|Private landmark|Raw note/)
  }
})

test('Phase 3.3: explicit replacement phrasing in EN, HI, Hinglish vs unordered conflict', () => {
  const rev = localBrief(['Initially Gate 5. Another message says Gate 3 instead of Gate 5.'])
  assert.equal(rev.originalGate, '5')
  assert.equal(rev.corrected, '3')
  assert.match(warning(rev, false), /Gate 5 was originally reported.*Gate 3/)

  const nineTwo = localBrief(['Gate 9 instead of Gate 2.'])
  assert.equal(nineTwo.originalGate, '2')
  assert.equal(nineTwo.corrected, '9')
  assert.match(warning(nineTwo, false), /Gate 2 was originally reported.*Gate 9/)

  const unordered = localBrief(['Gate 3 or Gate 5, unsure.'])
  assert.deepEqual(unordered.gates, ['3', '5'])
  assert.equal(unordered.originalGate, '')
  assert.equal(unordered.corrected, '')
  assert.equal(unordered.conflict, true)
  assert.doesNotMatch(warning(unordered, false), /originally reported/i)

  const hi = localBrief(['पहले गेट ३ बताया गया था। दूसरे संदेश में गेट ३ की जगह गेट ५ बताया गया।'])
  assert.equal(hi.originalGate, '3')
  assert.equal(hi.corrected, '5')

  const hinglish = localBrief([
    'Pehle Gate 5 bataya tha. Dusre message mein Gate 5 ki jagah Gate 3 hai.',
  ])
  assert.equal(hinglish.originalGate, '5')
  assert.equal(hinglish.corrected, '3')
  assert.match(warning(hinglish, false), /Gate 5 was originally reported.*Gate 3/)

  const multiMsg = localBrief([
    'Children stranded near Gate 3 in Delhi.',
    'Another message says Gate 5 instead of Gate 3.',
  ])
  assert.equal(multiMsg.originalGate, '3')
  assert.equal(multiMsg.corrected, '5')
  assert.equal(multiMsg.conflict, true)
})

test('Phase 3.3: simulated LB-13 PNG + text and LB-14 dual-media reversed attribution', async () => {
  // Simulated 3,193,331-byte PNG (local scene.png is not bundled in workspace).
  const pngBytes = new Uint8Array(3193331)
  pngBytes.set([137, 80, 78, 71, 13, 10, 26, 10])
  const scenePng = new File([pngBytes], 'scene.png', { type: 'image/png' })
  assert.equal((await inspectMedia(scenePng)).kind, 'image')

  const textMsg = 'An accompanying message claims that seven people are stuck behind a building.'
  const modelTextFact = {
    ...empty(1),
    kind: 'other',
    count: '7',
    counts: ['7'],
    trapped: true,
    urgent: true,
  }
  const modelImageFact = {
    ...empty(2),
    kind: 'flood',
    rising: false,
    trapped: false,
    count: '',
    counts: [],
  }
  const lb13 = assemble([modelTextFact, modelImageFact], [textMsg], [1, 2])
  assert.equal(lb13.facts[0].count, '7')
  assert.equal(lb13.facts[1].count, '')
  assert.equal(lb13.facts[1].rising, false)
  assert.deepEqual(lb13.counts, ['7'])
  assert.equal(lb13.rising, false)

  // LB-14: two attachments with no text (blank text slot at index 0 -> media ids [2, 3]).
  const scrFirst = assemble(
    [
      { ...empty(3), kind: 'flood', gate: '4', gates: ['4'], rising: false },
      { ...empty(2), kind: 'flood', gate: '2', gates: ['2'], rising: false },
    ],
    [''],
    [2, 3],
  )
  assert.equal(scrFirst.facts[0].id, 2)
  assert.equal(scrFirst.facts[0].gate, '2')
  assert.equal(scrFirst.facts[1].id, 3)
  assert.equal(scrFirst.facts[1].gate, '4')
  assert.equal(scrFirst.originalGate, '')
  assert.equal(scrFirst.corrected, '')
  assert.equal(scrFirst.conflict, true)
  assert.doesNotMatch(warning(scrFirst, false), /originally reported/i)

  // Reversed attachment selection order (audio as File 1 / id 2, screenshot as File 2 / id 3).
  const audioFirst = assemble(
    [
      { ...empty(2), kind: 'flood', gate: '4', gates: ['4'], rising: false },
      { ...empty(3), kind: 'flood', gate: '2', gates: ['2'], rising: false },
    ],
    [''],
    [2, 3],
  )
  assert.equal(audioFirst.facts[0].id, 2)
  assert.equal(audioFirst.facts[0].gate, '4')
  assert.equal(audioFirst.facts[1].id, 3)
  assert.equal(audioFirst.facts[1].gate, '2')
  assert.equal(audioFirst.originalGate, '')
  assert.equal(audioFirst.corrected, '')
  assert.equal(audioFirst.conflict, true)

  // Blank text fields preserve exact sparse IDs and require validated entries for every submitted source.
  const sparsePlan = buildSourcePlan(['Message 1', ''], [{ file: scenePng, kind: 'image' }])
  assert.deepEqual(sparsePlan.ids, [1, 3])
  assert.equal(sparsePlan.mediaStart, 3)
  assert.throws(() => validate([{ ...empty(1), count: '7' }], sparsePlan.ids))
  assert.throws(() =>
    validate(
      [
        { ...empty(1), count: '7' },
        { ...empty(2), kind: 'flood' },
      ],
      sparsePlan.ids,
    ),
  )
  assert.deepEqual(buildSourcePlan([''], []).ids, [])
  assert.throws(() => validate([], [1]))
})

test('Phase 4: LB-16 shareable vs private drafts, Hindi parity, stubbed clipboard, and print/UI privacy rules', async () => {
  const input =
    'I am in [SENDER_CITY]. My number is [CALLBACK]. [PERSON] is at [PRIVATE_ADDRESS] near Gate 4 of a school in Delhi. Rising water.'
  const b = localBrief([input])
  const clarification = 'PRIVATE_NOTE_ORCHID'
  const privateDraftEdit = 'PRIVATE_DRAFT_EDIT_42'

  for (const h of [false, true]) {
    const shareable = draft(b, h, false, 'remote', clarification, '')
    for (const secret of [
      '[CALLBACK]',
      '[PERSON]',
      '[PRIVATE_ADDRESS]',
      '[SENDER_CITY]',
      'Gate 4',
      'गेट 4',
      clarification,
      privateDraftEdit,
      'PRIVATE_STAGED_IMG.png',
    ]) {
      assert.ok(!shareable.includes(secret), `Shareable (h=${h}) leaked ${secret}`)
    }
    assert.match(shareable, /Delhi/)

    const privateBase = draft(b, h, true, 'remote', clarification, '')
    const privateEdited = draft(b, h, true, 'remote', clarification, privateDraftEdit)
    assert.ok(privateBase.includes(clarification))
    assert.ok(privateEdited.includes(privateDraftEdit))
    assert.ok(h ? privateBase.includes('बताया गया गेट 4') : privateBase.includes('Reported gate 4'))

    let copiedText = ''
    const status = await writeClipboard(shareable, {
      writeText: async (text) => {
        copiedText = text
      },
    })
    assert.equal(status, 'copied')
    assert.equal(copiedText, shareable)

    let copiedPrivate = ''
    assert.equal(
      await writeClipboard(privateEdited, {
        writeText: async (text) => {
          copiedPrivate = text
        },
      }),
      'copied',
    )
    assert.equal(copiedPrivate, privateEdited)
    assert.notEqual(copiedText, copiedPrivate)
  }

  assert.equal(
    await writeClipboard('fallback check', {
      writeText: async () => {
        throw Error('Clipboard blocked')
      },
    }),
    'manual',
  )
  assert.equal(await writeClipboard('no api', undefined), 'manual')

  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8')
  const printBlock = css.slice(css.indexOf('@media print'))
  assert.match(printBlock, /header,\s*main,\s*\.toast/)
  assert.match(printBlock, /\.inside > \*:not\(\.paper\):not\(\.row:first-child\)/)
  assert.doesNotMatch(css.slice(css.lastIndexOf('@media (max-width: 850px)')), /position:\s*sticky/)

  const sourcesCode = readFileSync(new URL('../src/Sources.tsx', import.meta.url), 'utf8')
  assert.match(sourcesCode, /await inspectMedia\(file\)/)
  assert.match(sourcesCode, /URL\.revokeObjectURL/)
})

test('Phase 4: LB-15 failure modes across mixed and media-only inputs preserve safe fallbacks without remote leaks', async () => {
  const pngHeader = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)
  const validPng = {
    file: new File([pngHeader], 'scene.png', { type: 'image/png' }),
    kind: 'image',
  }
  const fakeHeaderFile = new File(['NOT_A_PNG_HEADER'], 'fake.png', { type: 'image/png' })
  const oversizedBytes = new Uint8Array(4 * 1024 * 1024 + 128)
  oversizedBytes.set(pngHeader)
  const oversizedFile = new File([oversizedBytes], 'huge.png', { type: 'image/png' })

  await assert.rejects(() => inspectMedia(fakeHeaderFile), /File type mismatch/)
  await assert.rejects(() => inspectMedia(oversizedFile), /Unsupported file/)

  let remoteCalls = 0
  let nextError = new Error('unexpected')
  let isOnline = true

  const controller = createAnalysisController(
    {
      messages: ['Water is rising by the school.'],
      files: [validPng],
      role: 'remote',
      site: '',
      brief: localBrief(['Flood in Delhi']),
      live: true,
      busy: false,
      outcome: 'gemini',
      errorKind: null,
    },
    {
      isOnline: () => isOnline,
      runRemote: async (msgs, atts) => {
        remoteCalls++
        // Verify validation failures inside the remote parser classify cleanly.
        if (nextError === 'malformed-json') JSON.parse('{bad json')
        if (nextError === 'invalid-id') return assemble([{ ...empty(99) }], msgs, [1, 2])
        if (nextError === 'missing-source') return assemble([{ ...empty(1) }], msgs, [1, 2])
        if (nextError === 'duplicate-source') {
          return assemble([{ ...empty(1) }, { ...empty(1) }], msgs, [1, 2])
        }
        if (nextError === 'unexpected-field') {
          return assemble([{ ...empty(1), extraKey: 'bad' }, { ...empty(2) }], msgs, [1, 2])
        }
        void atts
        throw nextError
      },
    },
  )

  controller.cancelConsent()
  assert.equal(remoteCalls, 0)
  assert.equal(controller.getState().outcome, 'cancelled')

  const mixedMatrix = [
    ['offline', new TypeError('Failed to fetch'), false, 'network'],
    ['timeout', Object.assign(new Error('timeout'), { name: 'AbortError' }), true, 'timeout'],
    ['quota', { message: 'RESOURCE_EXHAUSTED', customErrorData: { status: 429 } }, true, 'quota'],
    ['malformed-json', 'malformed-json', true, 'response'],
    ['invalid-id', 'invalid-id', true, 'response'],
    ['missing-source', 'missing-source', true, 'response'],
    ['duplicate-source', 'duplicate-source', true, 'response'],
    ['unexpected-field', 'unexpected-field', true, 'response'],
  ]

  for (const [label, errorVal, online, expectedKind] of mixedMatrix) {
    nextError = errorVal
    isOnline = online
    const outcome = await controller.runRemoteAnalysis()
    const st = controller.getState()
    assert.equal(outcome, 'fallback', `${label} mixed failure should produce fallback`)
    assert.equal(st.outcome, 'fallback')
    assert.equal(st.live, false, `${label} fallback must never be labelled Gemini`)
    assert.equal(st.errorKind, expectedKind)
    assert.deepEqual(st.messages, ['Water is rising by the school.'])
    assert.equal(st.files.length, 1)
    assert.ok(st.brief?.rising)
    assert.doesNotMatch(describeGeminiError(st.errorKind, false), /AIza|RESOURCE_EXHAUSTED|stack/i)
  }

  // Media-only failure clears stale prior results and emits media-only-failure.
  controller.editMessages([''])
  controller.editFiles([validPng])
  isOnline = true
  nextError = { message: '429 quota exceeded', customErrorData: { status: 429 } }
  const mediaOutcome = await controller.runRemoteAnalysis()
  const mediaState = controller.getState()
  assert.equal(mediaOutcome, 'media-only-failure')
  assert.equal(mediaState.outcome, 'media-only-failure')
  assert.equal(mediaState.brief, null)
  assert.equal(mediaState.live, false)
  assert.equal(mediaState.errorKind, 'quota')
})

test('Phase 4: superseded async requests cannot overwrite newer results, labels, errors, or attachments', async () => {
  const pngA = {
    file: new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'old-a.png', {
      type: 'image/png',
    }),
    kind: 'image',
  }
  const pngB = {
    file: new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], 'new-b.png', {
      type: 'image/png',
    }),
    kind: 'image',
  }

  const pending = []

  const controller = createAnalysisController(
    {
      messages: ['Flood in Delhi near Gate 2'],
      files: [pngA],
      role: 'remote',
      site: '',
      brief: null,
      live: false,
      busy: false,
      outcome: 'sample',
      errorKind: null,
    },
    {
      runRemote: (_msgs, _files, _role, signal) => {
        let resolve
        let reject
        const promise = new Promise((res, rej) => {
          resolve = res
          reject = rej
        })
        pending.push({ promise, resolve, reject, signal })
        return promise
      },
    },
  )

  const briefA = localBrief(['Flood in Delhi near Gate 2'])
  const briefB = localBrief(['Road accident on Station Road, Noida'])

  // 1) Request A started -> user edits text & removes file A -> Request B completes -> Request A resolves last.
  const runA1 = controller.runRemoteAnalysis()
  assert.equal(controller.getState().busy, true)
  controller.editMessages(['Road accident in Noida'])
  controller.editFiles([])
  assert.equal(pending[0].signal.aborted, true)
  assert.equal(controller.getState().busy, false)

  const runB1 = controller.runRemoteAnalysis()
  pending[1].resolve(briefB)
  assert.equal(await runB1, 'gemini')
  pending[0].resolve(briefA)
  assert.equal(await runA1, 'superseded')

  let st = controller.getState()
  assert.equal(st.brief, briefB)
  assert.equal(st.live, true)
  assert.equal(st.outcome, 'gemini')
  assert.equal(st.errorKind, null)
  assert.equal(st.files.length, 0)

  // 2) Request A2 started -> user edits -> Request B2 completes -> Request A2 REJECTS last.
  controller.editMessages(['Water rising in Delhi'])
  controller.editFiles([pngA])
  const runA2 = controller.runRemoteAnalysis()
  controller.editMessages(['Updated Noida report'])
  controller.editFiles([pngB])
  const runB2 = controller.runRemoteAnalysis()
  pending[3].resolve(briefB)
  await runB2
  pending[2].reject(new Error('429 RESOURCE_EXHAUSTED'))
  assert.equal(await runA2, 'superseded')

  st = controller.getState()
  assert.equal(st.brief, briefB)
  assert.equal(st.live, true)
  assert.equal(st.outcome, 'gemini')
  assert.equal(st.errorKind, null)
  assert.deepEqual(
    st.files.map((f) => f.file.name),
    ['new-b.png'],
  )

  // 3) Request A3 started -> New report clears workspace -> resolve/reject later does nothing.
  controller.editFiles([pngA])
  const runA3 = controller.runRemoteAnalysis()
  controller.loadWorkspace([''], 'unsure', null)
  assert.equal(pending[4].signal.aborted, true)
  pending[4].reject(new Error('network error'))
  assert.equal(await runA3, 'superseded')

  st = controller.getState()
  assert.equal(st.brief, null)
  assert.equal(st.files.length, 0)
  assert.equal(st.outcome, 'sample')
  assert.equal(st.errorKind, null)

  // 4) Request A4 started -> New report -> Request B4 starts & finishes -> A4 rejects last.
  controller.editMessages(['Old flood'])
  controller.editFiles([pngA])
  const runA4 = controller.runRemoteAnalysis()
  controller.loadWorkspace([''], 'unsure', null)
  controller.editMessages(['Fresh Noida call'])
  controller.editFiles([pngB])
  const runB4 = controller.runRemoteAnalysis()
  pending[6].resolve(briefB)
  await runB4
  pending[5].resolve(briefA)
  assert.equal(await runA4, 'superseded')

  st = controller.getState()
  assert.equal(st.brief, briefB)
  assert.equal(st.files.length, 1)
  assert.equal(st.files[0].file.name, 'new-b.png')
  assert.equal(st.outcome, 'gemini')
  assert.equal(st.errorKind, null)
})

test('Phase 6: active flood with water need stays urgent flood, while post-flood supply stays relief', () => {
  const mixed = localBrief([
    'Floodwater is rising near Gate 2 of a school in Delhi. Three children are trapped and we need drinking water bottles.',
  ])
  assert.equal(mixed.kind, 'flood')
  assert.equal(mixed.trapped, true)
  assert.equal(mixed.rising, true)
  assert.equal(mixed.needsWater, true)
  assert.equal(mixed.urgent, true)
  assert.ok(recommended(mixed).some((r) => r.number === '1077'))
  assert.ok(recommended(mixed).some((r) => r.origin === 'NDMA Sachet'))

  const postFloodRelief = localBrief([
    'Floodwater receded and the road cleared, we need drinking water bottles at camp.',
  ])
  assert.equal(postFloodRelief.statusChanged, true)
  assert.equal(postFloodRelief.rising, false)
  assert.equal(postFloodRelief.needsWater, true)
  assert.equal(postFloodRelief.kind, 'relief')
  assert.ok(recommended(postFloodRelief).some((r) => r.origin === 'Goonj Rahat'))
})

test('Phase 6: purely historical trapped alerts stay Needs review, and Gemini assemble preserves polarity conflicts', () => {
  const oldTrapped = localBrief([
    'Yesterday three children were trapped near the school. This is an old alert.',
  ])
  assert.equal(oldTrapped.stale, true)
  assert.equal(oldTrapped.trapped, true)
  assert.equal(oldTrapped.urgent, false)
  assert.match(urgencyReason(oldTrapped, false), /past or outdated/i)

  const oldPlusLive = localBrief([
    'Yesterday water rose at Gate 3. Right now 3 children are still trapped at Gate 5.',
  ])
  assert.equal(oldPlusLive.stale, true)
  assert.equal(oldPlusLive.trapped, true)
  assert.equal(oldPlusLive.urgent, true)

  const assembledConflict = assemble(
    [{ ...empty(1), kind: 'flood', rising: true, urgent: true, gate: '2', gates: ['2'] }],
    ['Water is rising at Gate 2. Another message says water is not rising.'],
    [1],
  )
  assert.equal(assembledConflict.polarityConflict, true)
  assert.match(warning(assembledConflict, false), /conflict on whether hazards/i)

  const multiClauseMedical = localBrief([
    'No injuries at Gate 2. At Gate 4 one person is injured after a road crash.',
  ])
  assert.equal(multiClauseMedical.kind, 'collision')
  assert.equal(multiClauseMedical.noInjuryReport, true)
  assert.equal(multiClauseMedical.urgent, true)
})

test('Phase 6 judge robustness: sender phrasing variants, numeric ranges with and, Unicode nukta, and punctuation repeats', () => {
  const fromPrefix = localBrief(['From Ghaziabad: people trapped near school in Delhi.'])
  assert.equal(fromPrefix.sender, 'Ghaziabad')
  assert.equal(fromPrefix.scene, 'Delhi')

  const safeSender = localBrief(['I am safe in Ghaziabad. Water is rising at the Delhi school.'])
  assert.equal(safeSender.sender, 'Ghaziabad')
  assert.equal(safeSender.scene, 'Delhi')

  const rangeAnd = localBrief(['Between 3 and 5 children are stranded near the school.'])
  assert.deepEqual(rangeAnd.counts, ['3', '5'])
  assert.equal(rangeAnd.conflict, true)

  const precomposedHindi = localBrief(['मैं गा\u095Bियाबाद से हूँ। दिल्ली स्कूल के पास बाढ़ है।'])
  assert.equal(precomposedHindi.sender, 'Ghaziabad')
  assert.equal(precomposedHindi.scene, 'Delhi')

  const punctRepeat = localBrief([
    'Two people trapped near bridge.',
    'Two people trapped near bridge',
  ])
  assert.equal(punctRepeat.repeated, true)
  assert.deepEqual(punctRepeat.counts, ['2'])
})

test('Phase 6.1: R1-R9 bilingual EN/HI/Hinglish, single/multi-message, and reversed-order regression checks', () => {
  // R1 same-message & Hindi/Hinglish: safe children never label unspecified trapped group.
  for (const msgs of [
    ['Three children are safe at school, and people are trapped in Delhi.'],
    ['तीन बच्चे स्कूल में सुरक्षित हैं। दिल्ली में कुछ लोग फँसे हैं।'],
    ['Teen bachche school mein surakshit hain.', 'Delhi mein log phanse hain.'],
  ]) {
    const b = localBrief(msgs)
    assert.equal(b.trapped, true)
    assert.equal(b.metas[0].safeChildren, true)
    assert.doesNotMatch(urgencyReason(b, false), /children possibly stranded/i)
    assert.doesNotMatch(actionPlan(b, 'remote', false).join(' '), /3 children.*stranded/i)
    assert.doesNotMatch(actionPlan(b, 'remote', true).join(' '), /3 बच्चे फँसे/)
  }

  // Positive control: trapped children still attributed cleanly.
  const posCtrl = localBrief(['Three children are trapped in Delhi.'])
  assert.equal(posCtrl.trapped, true)
  assert.deepEqual(posCtrl.trappedCounts, ['3'])
  assert.equal(posCtrl.metas[0].trappedChildren, true)
  assert.match(urgencyReason(posCtrl, false), /children possibly stranded/i)
  assert.match(
    actionPlan(posCtrl, 'remote', false).join(' '),
    /3 children are reportedly stranded/i,
  )

  // R2 same-message, split, & Hindi location-scoped injury claims keep each gate paired without false conflict.
  const hiInj = localBrief(['गेट 2 पर किसी को चोट नहीं है। गेट 4 पर दुर्घटना में एक व्यक्ति घायल है।'])
  assert.equal(hiInj.kind, 'collision')
  assert.equal(hiInj.urgent, true)
  assert.equal(hiInj.injuryConflict, false)
  assert.equal(hiInj.gateConflict, false)
  assert.deepEqual(hiInj.gates, ['2', '4'])
  assert.equal(warning(hiInj, true), '')
  assert.match(
    summary(hiInj, true),
    /एक व्यक्ति के घायल होने की सूचना.*अलग स्थान पर किसी को चोट न होने की सूचना/,
  )
  assert.doesNotMatch(draft(hiInj, false, false, 'remote', '', ''), /Gate [24]/i)
  assert.doesNotMatch(draft(hiInj, true, false, 'remote', '', ''), /गेट [24]/i)

  // R3 / R4 / R9 in Hindi & Hinglish.
  const hiOld = localBrief([
    'मैं अभी गाज़ियाबाद में हूँ। कल दिल्ली में तीन बच्चे स्कूल के पास फँसे थे। यह पुराना संदेश है।',
  ])
  assert.equal(hiOld.stale, true)
  assert.equal(hiOld.urgent, false)
  assert.match(summary(hiOld, true), /पिछले समय|पुराने संदेश/)

  const hiNowTrap = localBrief(['कल बाढ़ आई थी। अब गेट 2 के पास तीन बच्चे फँसे हैं।'])
  assert.equal(hiNowTrap.trapped, true)
  assert.equal(hiNowTrap.urgent, true)

  const hinglishNowTrap = localBrief([
    'Kal baadh aayi thi. Ab gate 2 ke paas 3 bachche phanse hain.',
  ])
  assert.equal(hinglishNowTrap.trapped, true)
  assert.equal(hinglishNowTrap.urgent, true)

  // R5 / R6 condition-specific cessation across Hindi & reversed message order.
  const hiWaterUpdate = localBrief(['अपडेट: पानी अब नहीं बढ़ रहा है।', 'स्कूल के पास पानी बढ़ रहा है।'])
  assert.equal(hiWaterUpdate.waterStatusConflict, true)
  assert.match(summary(hiWaterUpdate, true), /पानी बढ़ना रुकने|नहीं बढ़ रहा/)
  assert.match(warning(hiWaterUpdate, true), /जल स्तर/)

  const hiRoadOpen = localBrief(['रास्ता अब खुला है। सड़क अब बंद नहीं है।'])
  assert.equal(hiRoadOpen.blocked, false)
  assert.equal(hiRoadOpen.waterStoppedRising, false)
  assert.doesNotMatch(actionPlan(hiRoadOpen, 'remote', true).join(' '), /पानी अब नहीं बढ़/)

  // R7 reversed order & Hindi keep flood resources for same Delhi incident, while multi-city stays separate.
  const splitHiRev = localBrief([
    'दिल्ली में इसी स्कूल में पीने के पानी की बोतलें चाहिए।',
    'दिल्ली में स्कूल के पास बाढ़ का पानी बढ़ रहा है। तीन बच्चे फँसे हैं।',
  ])
  assert.ok(recommended(splitHiRev).some((r) => r.origin === 'NDMA Sachet'))
  assert.ok(recommended(splitHiRev).some((r) => r.number === '1077'))

  const diffCities = localBrief(['Floodwater rising in Mumbai.', 'Need drinking water in Delhi.'])
  assert.equal(diffCities.scene, '')
  assert.ok(!recommended(diffCities).some((r) => r.number === '1077'))
})

test('Phase 6.2 A: distinct-gate injury reports stay associated across EN/HI/Hinglish, orders, and Gemini while same-site conflicts and alternatives remain active', () => {
  const cases = [
    ['No injuries at Gate 2. At Gate 4 one person is injured after a road crash.'],
    ['No injuries at Gate 2.', 'At Gate 4 one person is injured after a road crash.'],
    ['At Gate 4 one person is injured after a road crash.', 'No injuries at Gate 2.'],
    ['गेट 2 पर किसी को चोट नहीं है। गेट 4 पर दुर्घटना में एक व्यक्ति घायल है।'],
    ['गेट 2 पर किसी को चोट नहीं है।', 'गेट 4 पर दुर्घटना में एक व्यक्ति घायल है।'],
    ['गेट 4 पर दुर्घटना में एक व्यक्ति घायल है।', 'गेट 2 पर किसी को चोट नहीं है।'],
    ['Gate 2 par kisi ko chot nahi hai. Gate 4 par road accident mein ek vyakti ghayal hai.'],
  ]

  for (const msgs of cases) {
    const b = localBrief(msgs)
    assert.equal(b.kind, 'collision')
    assert.equal(b.urgent, true)
    assert.equal(b.injuryReported, true)
    assert.equal(b.noInjuryReport, true)
    assert.equal(b.injuryConflict, false)
    assert.equal(b.gateConflict, false)
    assert.equal(b.uncertain, false)
    assert.equal(b.conflict, false)
    assert.deepEqual([...b.gates].sort(), ['2', '4'])
    assert.equal(warning(b, false), '')
    assert.equal(warning(b, true), '')
    assert.equal(
      summary(b, false),
      'One person was reported injured. No injuries were reported at a separate location.',
    )
    assert.equal(
      summary(b, true),
      'एक व्यक्ति के घायल होने की सूचना है। एक अलग स्थान पर किसी को चोट न होने की सूचना है।',
    )
    assert.doesNotMatch(
      [...followUpQuestions(b, false), ...actionPlan(b, 'remote', false)].join(' '),
      /Gate 2 or Gate 4|Which gate|gate information is uncertain/i,
    )
    assert.doesNotMatch(
      [...followUpQuestions(b, true), ...actionPlan(b, 'remote', true)].join(' '),
      /गेट 2 या गेट 4|सही गेट|गेट की जानकारी अनिश्चित/,
    )

    const evEn = b.facts.flatMap((f, i) => evidenceItems(f, b.metas[i], false)).join(' | ')
    const evHi = b.facts.flatMap((f, i) => evidenceItems(f, b.metas[i], true)).join(' | ')
    assert.match(evEn, /Gate 2: No injuries reported/)
    assert.match(evEn, /Gate 4: 1 person reported injured/)
    assert.match(evHi, /गेट 2: चोट की सूचना नहीं/)
    assert.match(evHi, /गेट 4: 1 व्यक्ति घायल बताया गया/)

    const privEn = draft(b, false, true, 'remote', 'PRIV_NOTE_ALPINE', '')
    const privHi = draft(b, true, true, 'remote', 'PRIV_NOTE_ALPINE', '')
    assert.match(
      privEn,
      /Gate 2: No injuries reported.*Gate 4: 1 person reported injured|Gate 4: 1 person reported injured.*Gate 2: No injuries reported/,
    )
    assert.match(
      privHi,
      /गेट 2: चोट की सूचना नहीं.*गेट 4: 1 व्यक्ति घायल बताया गया|गेट 4: 1 व्यक्ति घायल बताया गया.*गेट 2: चोट की सूचना नहीं/,
    )

    const pubEn = draft(b, false, false, 'remote', 'PRIV_NOTE_ALPINE', 'Raw Name Gate 4')
    const pubHi = draft(b, true, false, 'remote', 'PRIV_NOTE_ALPINE', 'Raw Name Gate 4')
    assert.match(
      pubEn,
      /One person was reported injured\..*No injuries were reported at a separate location\./,
    )
    assert.match(
      pubHi,
      /एक व्यक्ति के घायल होने की सूचना है।.*एक अलग स्थान पर किसी को चोट न होने की सूचना है।/,
    )
    assert.doesNotMatch(pubEn, /Gate [24]|PRIV_NOTE_ALPINE|Raw Name/i)
    assert.doesNotMatch(pubHi, /गेट [24]|Gate [24]|PRIV_NOTE_ALPINE|Raw Name/i)
  }

  // Simulated Gemini flows with varying gate scalars retain separate associations without false conflict.
  const singleEn = 'No injuries at Gate 2. At Gate 4 one person is injured after a road crash.'
  for (const modelGate of ['4', '2', '']) {
    const g = assemble(
      [
        {
          ...empty(1),
          kind: 'collision',
          gate: modelGate,
          gates: ['2', '4'],
          count: '1',
          counts: ['1'],
          urgent: true,
          noInjuryReport: true,
        },
      ],
      [singleEn],
      [1],
    )
    assert.equal(g.injuryConflict, false)
    assert.equal(g.gateConflict, false)
    assert.equal(g.uncertain, false)
    assert.match(
      evidenceItems(g.facts[0], g.metas[0], false).join(' | '),
      /Gate 2: No injuries reported.*Gate 4: 1 person reported injured/,
    )
  }

  // Genuine contradiction at the SAME gate or ambiguous unlocated scope MUST remain a conflict.
  for (const sameSite of [
    ['No injuries at Gate 2.', 'At Gate 2 one person is injured after a road crash.'],
    ['गेट 2 पर किसी को चोट नहीं है।', 'गेट 2 पर दुर्घटना में एक व्यक्ति घायल है।'],
    ['No injuries reported.', 'At Gate 4 one person is injured after a road crash.'],
    ['No injuries at Gate 2.', 'One person is injured after a road crash.'],
  ]) {
    const c = localBrief(sameSite)
    assert.equal(c.injuryConflict, true)
    assert.equal(c.conflict, true)
    assert.match(warning(c, false), /conflicting injury claims/i)
    assert.match(warning(c, true), /चोट को लेकर स्रोतों में विरोधाभास/)
  }

  // Genuine gate uncertainty and explicit corrections remain intact in EN, HI, and Hinglish.
  for (const altText of [
    'Road accident near school. Gate 2 or Gate 4, unsure.',
    'स्कूल के पास दुर्घटना। गेट 2 या गेट 4, पता नहीं।',
    'School ke paas accident. Gate 2 ya Gate 4, pata nahi.',
  ]) {
    const alt = localBrief([altText])
    assert.equal(alt.gateConflict, true)
    assert.equal(alt.uncertain, true)
    assert.equal(alt.conflict, true)
    assert.match(warning(alt, false), /Gate 2 or Gate 4\?/)
    assert.match(warning(alt, true), /गेट 2 या गेट 4\?/)
  }

  for (const gateVal of ['3', '5', '']) {
    const corrMsg =
      'Five children are trapped near Gate 3. Another message says Gate 5 instead of Gate 3.'
    const corr = assemble(
      [
        {
          ...empty(1),
          kind: 'flood',
          gate: gateVal,
          gates: ['5', '3'],
          count: '5',
          urgent: true,
          trapped: true,
          correction: true,
        },
      ],
      [corrMsg],
      [1],
    )
    assert.equal(corr.originalGate, '3')
    assert.equal(corr.corrected, '5')
    assert.equal(corr.gateConflict, true)
    assert.match(warning(corr, false), /Gate 3 was originally reported.*Gate 5/)
  }
})

test('Phase 6.2 B: urgencyReason explains water-level updates consistently in EN/HI and simulated Gemini without dropping active hazards', () => {
  for (const pair of [
    ['Water is rising near the school.', 'Update: water is no longer rising.'],
    ['स्कूल के पास पानी बढ़ रहा है।', 'अपडेट: पानी अब नहीं बढ़ रहा है।'],
  ]) {
    const b = localBrief(pair)
    assert.equal(b.waterStatusConflict, true)
    assert.equal(b.urgent, true)
    assert.doesNotMatch(urgencyReason(b, false), /Reported triggers:\s*rising water/i)
    assert.doesNotMatch(urgencyReason(b, true), /बताए गए कारण:\s*पानी बढ़ रहा है/)
    assert.match(
      urgencyReason(b, false),
      /previously reported rising.*later report says it stopped rising.*unconfirmed/i,
    )
    assert.match(urgencyReason(b, true), /पहले पानी बढ़ने की सूचना थी.*पानी बढ़ना रुकने.*पुष्टि नहीं हुई/)
    assert.match(summary(b, false), /earlier reported rising.*no longer rising/i)
    assert.match(
      actionPlan(b, 'remote', false).join(' '),
      /earlier reported rising.*stopped rising/i,
    )
  }

  const gemWater = assemble(
    [
      { ...empty(1), kind: 'flood', rising: true, urgent: true },
      { ...empty(2), kind: 'flood', rising: false, statusChanged: true, urgent: false },
    ],
    ['Water is rising near the school.', 'Update: water is no longer rising.'],
    [1, 2],
  )
  assert.match(
    urgencyReason(gemWater, false),
    /previously reported rising.*stopped rising.*unconfirmed/i,
  )

  // With people still trapped, trapped urgency and unrelated warnings stay intact alongside the water note.
  const withTrapped = localBrief([
    'Water is rising near the school. Three children are trapped.',
    'Update: water is no longer rising.',
  ])
  assert.equal(withTrapped.urgent, true)
  assert.equal(withTrapped.trapped, true)
  assert.match(
    urgencyReason(withTrapped, false),
    /children possibly stranded.*previously reported rising.*stopped rising.*unconfirmed/i,
  )
  assert.match(
    urgencyReason(withTrapped, true),
    /बच्चों के फँसे होने की सूचना.*पहले पानी बढ़ने की सूचना थी.*पानी बढ़ना रुकने.*पुष्टि नहीं हुई/,
  )
  assert.match(warning(withTrapped, false), /Water-level status changed or conflicts/i)

  // Control: active rising water only.
  const activeCtrl = localBrief(['Water is rising near the school.'])
  assert.equal(urgencyReason(activeCtrl, false), 'Reported triggers: rising water.')
  assert.equal(urgencyReason(activeCtrl, true), 'बताए गए कारण: पानी बढ़ रहा है।')

  // Historical rising water alone cannot trigger active urgency.
  const oldFlood = localBrief(['Yesterday water was rising near the school.'])
  assert.equal(oldFlood.stale, true)
  assert.equal(oldFlood.rising, false)
  assert.equal(oldFlood.urgent, false)
  assert.match(urgencyReason(oldFlood, false), /past or outdated/i)

  // Media-only water conflict in either upload order avoids inventing chronology.
  const mRise = { ...empty(1), kind: 'flood', rising: true, urgent: true }
  const mStop = { ...empty(2), kind: 'flood', rising: false, statusChanged: true }
  for (const pair of [
    [mRise, mStop],
    [
      { ...mStop, id: 1 },
      { ...mRise, id: 2 },
    ],
  ]) {
    const mediaWater = assemble(pair, ['', ''], [1, 2])
    assert.equal(mediaWater.waterStatusConflict, true)
    assert.doesNotMatch(urgencyReason(mediaWater, false), /previously|later/i)
    assert.match(urgencyReason(mediaWater, false), /Conflicting water-level reports.*unconfirmed/i)
    assert.doesNotMatch(urgencyReason(mediaWater, true), /पहले.*बाद/)
    assert.match(urgencyReason(mediaWater, true), /जल स्तर को लेकर विरोधी दावे/)
  }
})

test('School flood: the message retains all three reported hazards through review', () => {
  const brief = localBrief([
    'Children are stuck near the school, roads are blocked and water levels are rising.',
  ])
  assert.equal(brief.kind, 'flood')
  assert.ok(brief.urgent && brief.trapped && brief.rising && brief.blocked && brief.children)
  assert.equal(brief.scene, '')
  assert.deepEqual(brief.counts, [])
  assert.match(summary(brief, false), /road is blocked/i)
  assert.match(actionPlan(brief, 'remote', false).join(' '), /blocked access/i)
  assert.match(draft(brief, true, false, 'remote', '', ''), /रास्ता बंद/)
  assert.ok(evidenceItems(brief.facts[0], brief.metas[0], false).includes('Road blocked'))
})

test('Access descriptions preserve plural routes, negation and changes in both word orders', () => {
  for (const msg of [
    'Streets are closed.',
    'Blocked roads near the school.',
    'Both bridges are impassable.',
    'Roads band hain.',
    'सड़कें बंद हैं।',
  ]) {
    assert.equal(localBrief([msg]).blocked, true, msg)
  }
  for (const msg of [
    'Roads are not blocked.',
    'No blocked roads.',
    'The bridges are not closed.',
  ]) {
    const b = localBrief([msg])
    assert.ok(b.negatedBlocked && !b.blocked, msg)
  }
  const update = localBrief(['Roads are no longer blocked.'])
  assert.ok(update.roadCleared && !update.blocked && !update.waterStoppedRising)
  for (const msg of [
    'The school is closed.',
    'The broadcast is blocked.',
    'Children are safe near the road.',
  ]) {
    assert.equal(localBrief([msg]).blocked, false, msg)
  }
})

test('A cut-off road alone does not establish that people are stranded', () => {
  for (const msg of [
    'The bridge is cut off.',
    'Access roads have been cut off.',
    'Both routes are now cut off.',
  ]) {
    const b = localBrief([msg])
    assert.equal(b.blocked, true, msg)
    assert.equal(b.trapped, false, msg)
    assert.equal(b.urgent, false, msg)
  }
  const b = localBrief(['The roads are cut off and children are trapped.'])
  assert.ok(b.blocked && b.trapped && b.urgent)
  const isolated = localBrief(['Three people are cut off near the school.'])
  assert.ok(isolated.trapped && isolated.urgent && !isolated.blocked)
})

test('Code quality and efficiency invariants: single-pass action plan, precompiled regexes, and clean module boundaries', () => {
  const b = localBrief([
    'Children are stuck near the school in Delhi, roads are blocked and water levels are rising.',
  ])
  const rec = recommended(b)
  assert.deepEqual(actionPlan(b, 'remote', false, rec), actionPlan(b, 'remote', false))

  const patternsCode = readFileSync(new URL('../src/patterns.ts', import.meta.url), 'utf8')
  const runtimeSection = patternsCode.slice(patternsCode.indexOf('export function normalizeInput'))
  assert.doesNotMatch(runtimeSection, /\bnew RegExp\b/)

  const entryCode = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  assert.match(entryCode, /\buseMemo\b/)
  assert.match(entryCode, /\buseCallback\b/)

  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.ok(
    vercel.headers.some(
      (h) =>
        h.source === '/assets/(.*)' &&
        h.headers.some((hdr) => hdr.key === 'Cache-Control' && /immutable/.test(hdr.value)),
    ),
  )
})
