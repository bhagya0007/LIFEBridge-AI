import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BookOpen,
  ChevronDown,
  CircleHelp,
  Languages,
  Layers3,
  LockKeyhole,
  Phone,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { describeGeminiError } from './aiError.ts'
import { isLocalDebugHost } from './config.ts'
import { localBrief, type Role } from './report.ts'
import { samples } from './samples.ts'
import { createAnalysisController, type SessionState } from './session.ts'
import ModalHost, { type Panel } from './Panels.tsx'
import { Sources } from './Sources.tsx'
import { BriefCard, Blank } from './BriefCard.tsx'
import { Mark } from './Scene.tsx'

const hasCoreEnv = !!(
  import.meta.env.VITE_FIREBASE_API_KEY &&
  import.meta.env.VITE_FIREBASE_PROJECT_ID &&
  import.meta.env.VITE_FIREBASE_APP_ID &&
  import.meta.env.VITE_GEMINI_MODEL
)
const devDebugEnabled =
  import.meta.env.DEV &&
  import.meta.env.MODE !== 'portable' &&
  import.meta.env.VITE_APPCHECK_DEBUG === 'true' &&
  isLocalDebugHost(window.location.hostname)
const prodReady =
  import.meta.env.MODE !== 'portable' && hasCoreEnv && !!import.meta.env.VITE_RECAPTCHA_SITE_KEY
const ready = import.meta.env.DEV
  ? hasCoreEnv && (!!import.meta.env.VITE_RECAPTCHA_SITE_KEY || devDebugEnabled)
  : prodReady

const createInitialSessionState = (): SessionState => ({
  messages: samples[0].messages,
  files: [],
  role: 'remote',
  site: '',
  brief: localBrief(samples[0].messages),
  live: false,
  busy: false,
  outcome: 'sample',
  errorKind: null,
})

const AppHeader = memo(function AppHeader({
  h,
  onDirectory,
  onGuide,
  onToggleLang,
}: {
  h: boolean
  onDirectory: () => void
  onGuide: () => void
  onToggleLang: () => void
}) {
  return (
    <header className="top">
      <div className="row container bar">
        <div className="brand row">
          <Mark />
          <span>
            LIFE<span>Bridge</span>
          </span>
          <b>AI</b>
        </div>
        <nav className="row links" aria-label={h ? 'सहायता' : 'Help'}>
          <button type="button" className="plain" onClick={onDirectory}>
            <BookOpen />
            {h ? 'निर्देशिका' : 'Help directory'}
          </button>
          <button type="button" className="plain" onClick={onGuide}>
            <CircleHelp />
            {h ? 'कैसे काम करता है' : 'How it works'}
          </button>
        </nav>
        <div className="row right">
          <button
            type="button"
            className="plain lang"
            lang={h ? 'en' : 'hi'}
            onClick={onToggleLang}
          >
            <Languages />
            {h ? 'English' : 'हिन्दी'}
          </button>
          <button
            type="button"
            className="emergency"
            aria-label={h ? 'आपातकाल 112 की जानकारी' : 'Emergency 112 information'}
            onClick={onDirectory}
          >
            <Phone />
            <span>{h ? 'आपातकाल' : 'Emergency'}</span> 112
          </button>
        </div>
      </div>
    </header>
  )
})

const WorkspaceHeading = memo(function WorkspaceHeading({
  h,
  onCases,
  onNew,
}: {
  h: boolean
  onCases: () => void
  onNew: () => void
}) {
  return (
    <div className="heading row between">
      <div>
        <h1>{h ? 'घटना की रिपोर्ट' : 'Incident workspace'}</h1>
        <p>
          {h
            ? 'अलग-अलग संदेशों को एक स्पष्ट रिपोर्ट में बदलें।'
            : 'Turn scattered messages into a clear, shareable report.'}
        </p>
      </div>
      <div className="row tools">
        <button type="button" className="outline" onClick={onCases}>
          <Layers3 />
          {h ? 'उदाहरण देखें' : 'Try a sample'}
          <ChevronDown size={16} />
        </button>
        <button type="button" className="new" onClick={onNew}>
          <Plus />
          {h ? 'नई रिपोर्ट' : 'New report'}
        </button>
      </div>
    </div>
  )
})

const WorkspaceFooter = memo(function WorkspaceFooter({
  h,
  onGuide,
  onNew,
}: {
  h: boolean
  onGuide: () => void
  onNew: () => void
}) {
  return (
    <footer className="row between">
      <span className="row">
        <LockKeyhole />
        {h
          ? 'केवल काल्पनिक उदाहरणों के लिए। कोई अनुरोध नहीं भेजा जाता।'
          : 'Use fictional data only. This demo cannot dispatch help.'}
      </span>
      <span className="row">
        <button type="button" className="plain mobile-help" onClick={onGuide}>
          <CircleHelp />
          {h ? 'जानकारी' : 'How it works'}
        </button>
        <button type="button" className="plain" onClick={onNew}>
          <RotateCcw />
          {h ? 'साफ़ करें' : 'Clear workspace'}
        </button>
      </span>
    </footer>
  )
})

export function App() {
  const [h, setH] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [state, setState] = useState<SessionState>(createInitialSessionState)
  const [revision, revise] = useState(0)
  const [version, setVersion] = useState(0)
  const [status, setStatus] = useState('')
  const viewer = useRef<HTMLDivElement>(null)
  const hRef = useRef(h)

  const [session] = useState(() =>
    createAnalysisController(state, {
      runRemote: async (msgs, atts, r, signal) => {
        if (import.meta.env.MODE === 'portable' || !ready || signal.aborted) {
          throw new DOMException('Aborted', 'AbortError')
        }
        const { analyze } = await import('./gemini.ts')
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
        return analyze(msgs, atts, r, signal)
      },
      onChange: setState,
    }),
  )

  useEffect(() => {
    hRef.current = h
    document.documentElement.lang = h ? 'hi' : 'en'
  }, [h])

  useEffect(() => {
    if (!status) return
    const id = window.setTimeout(() => setStatus(''), 2600)
    return () => clearTimeout(id)
  }, [status, revision])

  const close = useCallback(() => setPanel(null), [])
  const openDirectory = useCallback(() => setPanel('directory'), [])
  const openGuide = useCallback(() => setPanel('guide'), [])
  const openCases = useCallback(() => setPanel('cases'), [])
  const openConsent = useCallback(() => setPanel('consent'), [])
  const openReview = useCallback(() => setPanel('review'), [])
  const openNew = useCallback(() => setPanel('new'), [])

  const toggleLang = useCallback(() => {
    setStatus('')
    setH((v) => !v)
  }, [])

  const cancelConsent = useCallback(() => {
    close()
    session.cancelConsent()
    setStatus(
      hRef.current
        ? 'Gemini अनुरोध रद्द किया गया। कोई डेटा नहीं भेजा गया।'
        : 'Gemini request cancelled — nothing was sent.',
    )
  }, [close, session])

  const load = useCallback(
    (i: number) => {
      const s = samples[i]
      close()
      session.loadWorkspace(
        s?.messages ?? [''],
        s?.role ?? 'unsure',
        s ? localBrief(s.messages) : null,
      )
      setVersion((v) => v + 1)
      setStatus(
        s
          ? hRef.current
            ? 'नमूना खोला गया'
            : 'Fictional sample loaded'
          : hRef.current
            ? 'खाली रिपोर्ट तैयार है'
            : 'Workspace cleared',
      )
    },
    [close, session],
  )

  const notifyOutcome = useCallback((ai: boolean) => {
    revise((v) => v + 1)
    setStatus(
      ai
        ? hRef.current
          ? 'Gemini का ड्राफ्ट तैयार है'
          : 'Gemini draft ready for review'
        : hRef.current
          ? 'स्थानीय सारांश तैयार है'
          : 'Local brief updated',
    )
    requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 850px)').matches) {
        viewer.current?.focus({ preventScroll: true })
        viewer.current?.scrollIntoView({ block: 'start' })
      }
    })
  }, [])

  const refresh = useCallback(() => {
    session.runLocal()
    notifyOutcome(false)
  }, [session, notifyOutcome])

  const run = useCallback(async () => {
    close()
    if (import.meta.env.MODE === 'portable' || !ready) return
    const result = await session.runRemoteAnalysis()
    if (result === 'gemini') notifyOutcome(true)
    else if (result === 'fallback' || result === 'media-only-failure') revise((v) => v + 1)
  }, [close, session, notifyOutcome])

  const editRole = useCallback(
    (r: Role) => {
      setStatus('')
      session.editRole(r)
    },
    [session],
  )

  const editMessages = useCallback(
    (m: string[]) => {
      setStatus('')
      session.editMessages(m)
    },
    [session],
  )

  const editFiles = useCallback(
    (a: SessionState['files']) => {
      setStatus('')
      session.editFiles(a)
    },
    [session],
  )

  const updateSite = useCallback((nextSite: string) => session.setSite(nextSite), [session])

  const names = useMemo<Record<Panel, string>>(
    () => ({
      guide: h ? 'कैसे काम करता है' : 'How it works',
      directory: h ? 'सहायता निर्देशिका' : 'Help directory',
      review: h ? 'रिपोर्ट की समीक्षा' : 'Review report',
      consent: h ? 'Gemini से विश्लेषण' : 'Analyse with Gemini',
      new: h ? 'नई रिपोर्ट शुरू करें?' : 'Start a new report?',
      cases: h ? 'काल्पनिक उदाहरण' : 'Try a sample',
    }),
    [h],
  )

  const errorText = useMemo(
    () => (state.errorKind ? describeGeminiError(state.errorKind, h) : ''),
    [state.errorKind, h],
  )
  const textCount = useMemo(() => state.messages.filter((m) => m.trim()).length, [state.messages])
  const hasInput = Boolean(textCount > 0 || state.files.length)
  const startNewReport = useCallback(
    () => (hasInput ? setPanel('new') : load(-1)),
    [hasInput, load],
  )
  const retryConsent = ready ? openConsent : undefined

  return (
    <>
      <AppHeader h={h} onDirectory={openDirectory} onGuide={openGuide} onToggleLang={toggleLang} />
      <main className="container">
        <WorkspaceHeading h={h} onCases={openCases} onNew={startNewReport} />
        <div className="workspace">
          <Sources
            key={version}
            h={h}
            role={state.role}
            messages={state.messages}
            textCount={textCount}
            files={state.files}
            busy={state.busy}
            ready={ready}
            refresh={refresh}
            stale={!state.brief}
            ask={openConsent}
            error={errorText}
            changeRole={editRole}
            change={editMessages}
            attach={editFiles}
          />
          <div
            className="result"
            ref={viewer}
            tabIndex={-1}
            aria-label={h ? 'रिपोर्ट' : 'Report'}
            role="region"
          >
            {state.brief ? (
              <BriefCard
                key={version + '-' + revision}
                h={h}
                b={state.brief}
                role={state.role}
                live={state.live}
                mediaStart={state.messages.length + 1}
                files={state.files}
                outcome={state.outcome}
                errorMessage={errorText}
                onRetry={retryConsent}
                site={state.site}
                change={updateSite}
                review={openReview}
              />
            ) : (
              <Blank
                h={h}
                dirty={hasInput}
                textCount={textCount}
                mediaCount={state.files.length}
                outcome={state.outcome}
                errorMessage={errorText}
                onRetry={retryConsent}
              />
            )}
          </div>
        </div>
        <WorkspaceFooter h={h} onGuide={openGuide} onNew={openNew} />
      </main>
      <div className="toast" role="status">
        {status}
      </div>
      {panel && (
        <ModalHost
          panel={panel}
          title={names[panel]}
          h={h}
          ready={ready}
          role={state.role}
          site={state.site}
          brief={state.brief}
          samples={samples}
          close={close}
          cancelConsent={cancelConsent}
          run={run}
          load={load}
        />
      )}
    </>
  )
}
