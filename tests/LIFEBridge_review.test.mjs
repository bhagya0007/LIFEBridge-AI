// Run from the project root using Node 24.12+
// node --experimental-strip-types --test /path/to/LIFEBridge_review.test.mjs
// Independent fictional cases for 5bee1aa. No credentials or network required.
import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const src = (name) => pathToFileURL(resolve('src', name + '.ts')).href
const [report, validation] = await Promise.all([import(src('report')), import(src('validation'))])
const { localBrief, actionPlan, summary, urgencyReason, draft, recommended, warning, empty } =
  report
const { assemble } = validation
const steps = (b, hi = false) => actionPlan(b, 'remote', hi).join(' ')
const shared = (b, hi = false) => draft(b, hi, false, 'remote', 'PRIVATE_NOTE_ORCHID', '')

test('C1 | Explicit gate correction survives a reversed model array', () => {
  const message =
    'I am currently in Ghaziabad. I received a message from a school in Delhi saying that five children are stranded near Gate 3 due to rising floodwater. The main road is blocked. Another message says Gate 5 instead of Gate 3.'
  const b = localBrief([message])
  assert.equal(b.scene, 'Delhi')
  assert.equal(b.sender, 'Ghaziabad')
  assert.deepEqual(b.counts, ['5'])
  for (const gate of ['3', '5']) {
    const model = { ...b.facts[0], gate, gates: ['5', '3'], correction: true }
    const result = assemble([model], [message], [1])
    assert.deepEqual([result.originalGate, result.corrected], ['3', '5'])
    assert.ok(result.conflict)
  }
})

test('C2 | Shareable drafts withhold the sender, private note and gates', () => {
  const b = localBrief([
    'I am in Ghaziabad. A school in Delhi reports flooding at Gate 2 or Gate 4.',
  ])
  assert.equal(b.sender, 'Ghaziabad')
  assert.equal(b.scene, 'Delhi')
  assert.equal(b.gates.length, 2)
  for (const hi of [false, true]) {
    assert.match(draft(b, hi, true, 'remote', 'PRIVATE_NOTE_ORCHID', ''), /PRIVATE_NOTE_ORCHID/)
    assert.doesNotMatch(
      shared(b, hi),
      /Ghaziabad|गाज़ियाबाद|PRIVATE_NOTE_ORCHID|(?:gate|गेट)\s*[24२४]/i,
    )
  }
})

test('R1 | Three safe children cannot become the trapped group in a separate report', () => {
  for (const messages of [
    ['Three children are safe at school.', 'People are trapped in Delhi.'],
    ['People are trapped in Delhi.', 'Three children are safe at school.'],
  ]) {
    const b = localBrief(messages)
    assert.ok(b.trapped)
    assert.doesNotMatch(steps(b), /(?:3|three) (?:children|people) are reportedly stranded/i)
    assert.doesNotMatch(urgencyReason(b, false), /children possibly stranded/i)
    assert.doesNotMatch(steps(b, true), /[3३] बच्चे फँसे बताए गए हैं/)
  }
})

test('R2 | The existing mixed-injury fixture must not produce a blanket denial', () => {
  const b = localBrief([
    'No injuries at Gate 2. At Gate 4 one person is injured after a road crash.',
  ])
  assert.equal(b.urgent, true)
  assert.equal(b.kind, 'collision')
  for (const text of [summary(b, false), shared(b)]) {
    assert.doesNotMatch(text, /Sources suggest no injuries have been reported\./i)
    assert.match(text, /injured|injury|injuries|conflicting reports/i)
  }
})

test('R3 | Current sender location does not refresh an old alert', () => {
  const b = localBrief([
    'I am currently in Ghaziabad. Yesterday three children were trapped near a school in Delhi. This is an old alert.',
  ])
  assert.equal(b.stale, true)
  assert.equal(b.urgent, false)
})

test('R4 | A current trapping clause stays active after past flood context', () => {
  const b = localBrief(['Yesterday there was a flood. Now three children are trapped near Gate 2.'])
  assert.equal(b.trapped, true)
  assert.equal(b.urgent, true)
})

test('R5 | Both sides of a water level update must be visible', () => {
  const b = localBrief(['Water is rising near the school.', 'Update: water is no longer rising.'])
  assert.match(
    [summary(b, false), warning(b, false), steps(b)].join(' '),
    /no longer rising|stopped rising|ceased|conflict|disagree|changed|earlier report/i,
  )
  assert.doesNotMatch(shared(b), /Sources suggest water is rising\.\s*$/i)
})

test('R6 | Road reopening cannot produce a change in water level', () => {
  const b = localBrief(['The road is no longer blocked.'])
  assert.equal(b.blocked, false)
  assert.doesNotMatch(steps(b), /water is reported as no longer rising/i)
  assert.doesNotMatch(steps(b, true), /पानी अब नहीं बढ़/)
})

test('R7 | Splitting a related supply request must not remove flood resources', () => {
  const a = 'Floodwater is rising at a school in Delhi. Three children are trapped.'
  const c = 'We need drinking water bottles at the same school in Delhi.'
  const merged = localBrief([a + ' ' + c])
  const split = localBrief([a, c])
  assert.ok(split.urgent && split.rising && split.needsWater)
  const original = recommended(merged).filter(
    (r) => r.origin === 'NDMA Sachet' || r.number === '1077',
  )
  assert.equal(original.length, 2)
  const after = recommended(split).map((r) => r.url)
  for (const r of original) assert.ok(after.includes(r.url), 'Missing resource for ' + r.origin)
})

test('R8 | An attachment correction flag alone cannot establish upload chronology', () => {
  const first = { ...empty(2), gate: '2', gates: ['2'] }
  const second = { ...empty(3), gate: '4', gates: ['4'], correction: true }
  for (const pair of [
    [first, second],
    [second, first],
  ]) {
    const b = assemble(
      pair.map((f, i) => ({ ...f, id: i + 2 })),
      [''],
      [2, 3],
    )
    assert.equal(b.conflict, true)
    assert.deepEqual([...b.gates].sort(), ['2', '4'])
    assert.ok(
      !b.originalGate && !b.corrected,
      'Upload order assigned a timeline: ' + warning(b, false),
    )
  }
})

test('R9 | Historical trapping stays visibly historical in exported text and actions', () => {
  const b = localBrief([
    'Yesterday three children were trapped near the school. This is an old alert.',
  ])
  assert.equal(b.urgent, false)
  const historical =
    /historical|past |previous|yesterday|old alert|outdated|earlier|current status|current conditions|no longer|were trapped|were stranded/i
  assert.match(shared(b), historical)
  assert.match(steps(b), historical)
  assert.doesNotMatch(steps(b), /3 children are reportedly stranded/i)
})
