import { memo, useCallback, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  BookOpen,
  Check,
  ClipboardList,
  FileCheck2,
  Flag,
  Info,
  MapPin,
  MessagesSquare,
  Navigation,
  RefreshCw,
  ShieldCheck,
  ShieldQuestion,
  Users,
  Waypoints,
} from 'lucide-react'
import { Directory } from './Directory.tsx'
import {
  actionPlan,
  evidenceItems,
  followUpQuestions,
  missingDetails,
  recommended,
  summary,
  title,
  urgencyReason,
  warning,
  type AnalysisOutcome,
  type Attachment,
  type Brief,
  type Role,
} from './report.ts'
import { Scene } from './Scene.tsx'

type Props = {
  b: Brief
  h: boolean
  role: Role
  site: string
  change: (s: string) => void
  review: () => void
  live: boolean
  mediaStart: number
  files: Attachment[]
  outcome: AnalysisOutcome
  errorMessage: string
  onRetry?: () => void
}

function peopleSummaryLabel(b: Brief, h: boolean, unknownLabel: string): string {
  if (b.trapped) {
    if (b.trappedCounts.length === 1) return b.trappedCounts[0]
    if (b.trappedChildren) return h ? 'बच्चे' : 'Children'
    return unknownLabel
  }
  if (b.counts.length === 1) return b.counts[0]
  if (b.children) return h ? 'बच्चे' : 'Children'
  if (b.safeCounts.length === 1) {
    return h ? `${b.safeCounts[0]} सुरक्षित` : `${b.safeCounts[0]} reported safe`
  }
  if (b.safeChildren) return h ? 'सुरक्षित' : 'Reported safe'
  return unknownLabel
}

const Evidence = memo(function Evidence({
  b,
  h,
  mediaStart,
  files,
}: {
  b: Brief
  h: boolean
  mediaStart: number
  files: Attachment[]
}) {
  const rows = useMemo(
    () =>
      b.facts.map((f) => {
        const meta = b.metas.find((m) => m.id === f.id)
        const items = evidenceItems(f, meta, h)
        const media = f.id >= mediaStart ? files[f.id - mediaStart] : undefined
        const heading =
          f.id >= mediaStart
            ? (h ? 'फ़ाइल ' : 'File ') +
              (f.id - mediaStart + 1) +
              (media
                ? ' · ' +
                  media.file.name +
                  ' (' +
                  (media.kind === 'image' ? (h ? 'चित्र' : 'image') : h ? 'ऑडियो' : 'audio') +
                  ')'
                : '')
            : (h ? 'संदेश ' : 'Message ') + f.id
        return { id: f.id, heading, text: items.join(' · ') }
      }),
    [b, h, mediaStart, files],
  )

  return (
    <div className="evidence">
      {rows.map((row) => (
        <div className="fact" key={row.id}>
          <strong>{row.heading}</strong>
          <div>{row.text || (h ? 'कोई विवरण नहीं मिला' : 'No details extracted')}</div>
        </div>
      ))}
      <small>
        {h
          ? 'स्रोत के दावों की स्वतंत्र पुष्टि नहीं हुई है।'
          : 'These are extracted claims. Check each against the original.'}
      </small>
    </div>
  )
})

const Actions = memo(function Actions({ b, role, h }: { b: Brief; role: Role; h: boolean }) {
  const items = useMemo(() => recommended(b), [b])
  const steps = useMemo(() => actionPlan(b, role, h, items), [b, role, h, items])
  return (
    <div className="actions">
      <ol>
        {steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      <Directory h={h} items={items} />
    </div>
  )
})

const BriefBanner = memo(function BriefBanner({
  b,
  h,
  live,
  titleText,
}: {
  b: Brief
  h: boolean
  live: boolean
  titleText: string
}) {
  return (
    <div className="sceneBox">
      <Scene kind={b.kind} school={b.places.includes('School')} />
      <div className="headertext">
        <span className={'chip ' + (b.urgent ? 'urgent' : '')}>
          <ShieldQuestion />
          {b.urgent
            ? h
              ? 'संभावित आपात स्थिति'
              : 'Possible emergency'
            : h
              ? 'समीक्षा आवश्यक'
              : 'Needs review'}
        </span>
        <h2>{titleText}</h2>
        <div className="lead">
          <MapPin />
          {b.scene || (h ? 'स्थान अज्ञात' : 'Location unknown')} <span>·</span>{' '}
          {live ? 'Gemini' : h ? 'स्थानीय ड्राफ्ट' : 'Local draft'}
        </div>
      </div>
    </div>
  )
})

const StatusBanner = memo(function StatusBanner({
  outcome,
  fileCount,
  errorMessage,
  h,
  onRetry,
}: {
  outcome: AnalysisOutcome
  fileCount: number
  errorMessage: string
  h: boolean
  onRetry?: () => void
}) {
  if (outcome === 'fallback') {
    return (
      <div className="fallback-alert" role="alert">
        <AlertTriangle />
        <div>
          <strong>
            {h
              ? 'Gemini असफल रहा — केवल टेक्स्ट का स्थानीय सारांश'
              : 'Gemini request failed — text-only local fallback'}
          </strong>
          <p>{errorMessage}</p>
          <p>
            {fileCount > 0
              ? h
                ? 'यहाँ केवल टेक्स्ट नियम उपयोग किए गए हैं; संलग्न चित्र या ऑडियो के निष्कर्ष शामिल नहीं हैं।'
                : 'Only text messages were used; no image or audio findings from attached files are included.'
              : h
                ? 'यह सारांश केवल स्थानीय टेक्स्ट नियमों से बनाया गया है।'
                : 'Only local text rules were used because remote analysis did not complete.'}
          </p>
          {onRetry && (
            <button type="button" className="outline retry-btn" onClick={onRetry}>
              <RefreshCw />
              {h ? 'Gemini से फिर कोशिश करें' : 'Retry with Gemini'}
            </button>
          )}
        </div>
      </div>
    )
  }
  if (outcome === 'local' && fileCount > 0) {
    return (
      <div className="info notice-banner" role="status">
        <Info />
        <span>
          {h
            ? 'स्थानीय टेक्स्ट मोड चुना गया है। संलग्न चित्र या ऑडियो फ़ाइलों का विश्लेषण नहीं किया गया।'
            : 'Local text rules selected. Attached image or audio files were not analysed.'}
        </span>
      </div>
    )
  }
  if (outcome === 'cancelled') {
    return (
      <div className="info notice-banner" role="status">
        <ShieldCheck />
        <span>
          {h
            ? 'Gemini अनुरोध रद्द किया गया। कोई डेटा या फ़ाइल बाहर नहीं भेजी गई।'
            : 'Gemini confirmation cancelled. No messages or attachments left this page.'}
        </span>
      </div>
    )
  }
  return null
})

const ClarificationBox = memo(function ClarificationBox({
  h,
  site,
  questions,
  change,
}: {
  h: boolean
  site: string
  questions: string[]
  change: (s: string) => void
}) {
  const [editing, setEditing] = useState(!site)
  const [text, setText] = useState(site)
  const inputRef = useRef<HTMLInputElement>(null)
  const editButtonRef = useRef<HTMLButtonElement>(null)

  const submit = useCallback(
    (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      const trimmed = text.trim()
      if (!trimmed) return
      change(trimmed)
      setEditing(false)
      requestAnimationFrame(() => editButtonRef.current?.focus())
    },
    [text, change],
  )

  const beginEdit = useCallback(() => {
    change('')
    setEditing(true)
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [change])

  return (
    <div className="clarify">
      {editing ? (
        <form onSubmit={submit}>
          <label htmlFor="clarification">
            {questions[0]} <span className="quiet">{h ? 'वैकल्पिक' : 'Optional'}</span>
          </label>
          <div className="row">
            <input
              ref={inputRef}
              id="clarification"
              value={text}
              maxLength={140}
              placeholder={h ? 'निजी कॉल में जानकारी जोड़ें' : 'Add to the private call brief'}
              onChange={(e) => setText(e.target.value)}
            />
            <button type="submit" disabled={!text.trim()} className="outline">
              <Check />
              {h ? 'जोड़ें' : 'Add'}
            </button>
          </div>
        </form>
      ) : (
        <div className="saved">
          <div>
            <small>{h ? 'आपकी जानकारी • निजी' : 'Your clarification · private'}</small>
            <strong>{site}</strong>
          </div>
          <button type="button" ref={editButtonRef} className="plain" onClick={beginEdit}>
            {h ? 'बदलें' : 'Edit'}
          </button>
        </div>
      )}
      {questions.length > 1 && (
        <details className="more-questions">
          <summary>
            {h
              ? `अन्य उपयोगी प्रश्न (${questions.length - 1})`
              : `More questions to verify (${questions.length - 1})`}
          </summary>
          <ul>
            {questions.slice(1).map((q, i) => (
              <li key={i}>{q}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
})

const SummaryTab = memo(function SummaryTab({
  b,
  h,
  site,
  change,
}: {
  b: Brief
  h: boolean
  site: string
  change: (s: string) => void
}) {
  const unknown = h ? 'पता नहीं' : 'Unknown'
  const derived = useMemo(
    () => ({
      summaryText: summary(b, h),
      warn: warning(b, h),
      missing: missingDetails(b, h),
      reason: urgencyReason(b, h),
      questions: followUpQuestions(b, h),
      peopleLabel: peopleSummaryLabel(b, h, unknown),
    }),
    [b, h, unknown],
  )

  return (
    <div>
      <p className="desc">{derived.summaryText}</p>
      <div className="facts">
        <div>
          <small>
            <Navigation />
            {h ? 'भेजने वाला' : 'Sender'}
          </small>
          <strong>{b.sender || unknown}</strong>
        </div>
        <div>
          <small>
            <MapPin />
            {h ? 'घटनास्थल' : 'Incident site'}
          </small>
          <strong>{b.scene || unknown}</strong>
        </div>
        <div>
          <small>
            <Users />
            {h ? 'लोग' : 'People'}
          </small>
          <strong>{derived.peopleLabel}</strong>
        </div>
      </div>
      {derived.warn ? (
        <div className="warning">
          <AlertTriangle />
          <div>
            <strong>
              {b.conflict
                ? h
                  ? 'विरोधी जानकारी'
                  : 'Conflicting details'
                : h
                  ? 'जानकारी जाँचें'
                  : 'Check the source'}
            </strong>
            <span>{derived.warn}</span>
          </div>
        </div>
      ) : (
        <div className="info">
          <Info />
          <span>
            {h
              ? 'समय, स्थान और संख्या की पुष्टि करें।'
              : 'Check the location, time and number of people before sharing.'}
          </span>
        </div>
      )}
      <div className="breakdown">
        <p>
          <strong>{h ? 'प्राथमिकता का आधार:' : 'Assessment basis:'}</strong> {derived.reason}
        </p>
        {derived.missing.length > 0 && (
          <p>
            <strong>{h ? 'अधूरी जानकारी:' : 'Still missing:'}</strong> {derived.missing.join(', ')}
          </p>
        )}
      </div>
      <ClarificationBox h={h} site={site} questions={derived.questions} change={change} />
    </div>
  )
})

export const BriefCard = memo(function BriefCard({
  b,
  h,
  role,
  site,
  change,
  review,
  live,
  mediaStart,
  files,
  outcome,
  errorMessage,
  onRetry,
}: Props) {
  const [tab, setTab] = useState(0)
  const titleText = useMemo(() => title(b, h), [b, h])
  const tabs: [string, typeof Flag][] = [
    [h ? 'सारांश' : 'Summary', ClipboardList],
    [h ? 'साक्ष्य' : 'Evidence', Waypoints],
    [h ? 'अगले कदम' : 'Next steps', Flag],
  ]

  return (
    <section className="card brief" aria-label={h ? 'घटना सारांश' : 'Incident brief'}>
      <BriefBanner b={b} h={h} live={live} titleText={titleText} />
      <nav className="row tabs" aria-label={h ? 'सारांश के भाग' : 'Brief sections'}>
        {tabs.map(([label, Icon], i) => (
          <button type="button" key={i} aria-pressed={tab === i} onClick={() => setTab(i)}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <div className="brief-content">
        <StatusBanner
          outcome={outcome}
          fileCount={files.length}
          errorMessage={errorMessage}
          h={h}
          onRetry={onRetry}
        />
        {tab === 0 ? (
          <SummaryTab b={b} h={h} site={site} change={change} />
        ) : tab === 1 ? (
          <Evidence b={b} h={h} mediaStart={mediaStart} files={files} />
        ) : (
          <Actions b={b} role={role} h={h} />
        )}
      </div>
      <div className="brief-footer">
        <button type="button" className="review" onClick={review}>
          <FileCheck2 />
          {h ? 'रिपोर्ट की समीक्षा करें' : 'Review report'}
        </button>
      </div>
    </section>
  )
})

function blankHeading(outcome: AnalysisOutcome, dirty: boolean, h: boolean): string {
  if (outcome === 'cancelled') {
    return h ? 'Gemini अनुरोध रद्द किया गया' : 'Gemini request cancelled'
  }
  if (dirty) return h ? 'स्रोत बदल गए हैं' : 'Sources changed'
  return h ? 'आपका सारांश' : 'Your incident brief'
}

function blankDescription(
  outcome: AnalysisOutcome,
  dirty: boolean,
  textCount: number,
  mediaCount: number,
  h: boolean,
): string {
  if (outcome === 'cancelled') {
    return h
      ? 'कोई संदेश या फ़ाइल बाहर नहीं भेजी गई। आगे बढ़ने के लिए विश्लेषण चुनें।'
      : 'Nothing left this page. Choose Gemini or local text rules to build a brief.'
  }
  if (dirty) {
    return h
      ? `नई जानकारी के साथ सारांश बनाएँ (${textCount} टेक्स्ट, ${mediaCount} फ़ाइल)।`
      : `Run analysis to review ${textCount} text source(s) and ${mediaCount} attachment(s).`
  }
  return h
    ? 'एक काल्पनिक संदेश जोड़ें या नमूना चुनें।'
    : 'Enter a fictional message or try a sample to begin.'
}

export const Blank = memo(function Blank({
  h,
  dirty,
  textCount = 0,
  mediaCount = 0,
  outcome = 'sample',
  errorMessage = '',
  onRetry,
}: {
  h: boolean
  dirty: boolean
  textCount?: number
  mediaCount?: number
  outcome?: AnalysisOutcome
  errorMessage?: string
  onRetry?: () => void
}) {
  if (outcome === 'media-only-failure') {
    return (
      <section className="card empty" role="alert">
        <div className="empty-icon empty-alert">
          <AlertTriangle />
        </div>
        <h2>{h ? 'कोई विश्लेषण उपलब्ध नहीं है' : 'No analysis available'}</h2>
        <p>
          {errorMessage}{' '}
          {h
            ? 'कोई टेक्स्ट संदेश नहीं दिया गया था और संलग्न मीडिया का दूरस्थ विश्लेषण पूरा नहीं हो सका। कोई पिछला परिणाम नहीं दिखाया जा रहा।'
            : 'No text messages were provided and remote media analysis did not complete. Previous results were cleared.'}
        </p>
        {onRetry && (
          <button type="button" className="outline retry-btn" onClick={onRetry}>
            <RefreshCw />
            {h ? 'Gemini से फिर कोशिश करें' : 'Retry with Gemini'}
          </button>
        )}
      </section>
    )
  }

  return (
    <section className="card empty">
      <div className="empty-icon">{dirty ? <MessagesSquare /> : <BookOpen />}</div>
      <h2>{blankHeading(outcome, dirty, h)}</h2>
      <p>{blankDescription(outcome, dirty, textCount, mediaCount, h)}</p>
    </section>
  )
})
