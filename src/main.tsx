import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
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
  TriangleAlert,
} from 'lucide-react'
import { describeGeminiError } from './aiError.ts'
import { isLocalDebugHost } from './config.ts'
import { localBrief, type Role } from './report.ts'
import { createAnalysisController, type SessionState } from './session.ts'
import { Dialog, Directory, Guide, Consent, Review, type Panel } from './Panels.tsx'
import { Sources } from './Sources.tsx'
import { BriefCard, Blank } from './BriefCard.tsx'
import { Mark } from './Scene.tsx'
import './style.css'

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
const samples: { name: [string, string]; role: Role; messages: string[] }[] = [
  {
    name: ['School flood', 'स्कूल के पास बाढ़'],
    role: 'remote',
    messages: [
      'I’m in Ghaziabad. A forwarded message says children are stuck near Gate 2 of a school in Delhi.',
      'Paani badh raha hai. Doosre message mein Gate 4 likha hai.',
    ],
  },
  {
    name: ['Road accident', 'सड़क दुर्घटना'],
    role: 'here',
    messages: [
      'Sadak par accident hua hai. Ek person injured hai.',
      'A witness reports a road accident on Station Road, Noida.',
    ],
  },
  {
    name: ['Water shortage', 'पानी की कमी'],
    role: 'remote',
    messages: ['गाज़ियाबाद में शिविर में पीने का पानी कम है। हमें पानी चाहिए। शिविर का नाम पता नहीं है।'],
  },
  {
    name: ['Repeated message', 'दोहराया संदेश'],
    role: 'unsure',
    messages: ['दो लोग पुल के पास फँसे हैं।', 'दो लोग पुल के पास फँसे हैं।'],
  },
  {
    name: ['Offer to donate', 'दान की पेशकश'],
    role: 'here',
    messages: ['Hum dry food packets donate kar sakte hain. Collection point kahan milega?'],
  },
]
function App() {
  const [h, setH] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const [state, setState] = useState<SessionState>(() => ({
    messages: samples[0].messages,
    files: [],
    role: 'remote',
    site: '',
    brief: localBrief(samples[0].messages),
    live: false,
    busy: false,
    outcome: 'sample',
    errorKind: null,
  }))
  const [revision, revise] = useState(0)
  const [version, setVersion] = useState(0)
  const [status, setStatus] = useState('')
  const viewer = useRef<HTMLDivElement>(null)
  const hRef = useRef(h)
  hRef.current = h

  const controllerRef = useRef<ReturnType<typeof createAnalysisController> | null>(null)
  controllerRef.current ??= createAnalysisController(state, {
    runRemote: async (msgs, atts, r, signal) => {
      if (import.meta.env.MODE === 'portable' || !ready || signal.aborted) {
        throw new DOMException('Aborted', 'AbortError')
      }
      const { analyze } = await import('./gemini.ts')
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
      return analyze(msgs, atts, r, signal)
    },
    onChange: setState,
  })
  const session = controllerRef.current

  useEffect(() => {
    document.documentElement.lang = h ? 'hi' : 'en'
  }, [h])
  useEffect(() => {
    if (status) {
      const id = window.setTimeout(() => setStatus(''), 2600)
      return () => clearTimeout(id)
    }
  }, [status, revision])
  const close = () => setPanel(null)
  function cancelConsent() {
    close()
    session.cancelConsent()
    setStatus(
      h
        ? 'Gemini अनुरोध रद्द किया गया। कोई डेटा नहीं भेजा गया।'
        : 'Gemini request cancelled — nothing was sent.',
    )
  }
  function load(i: number) {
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
        ? h
          ? 'नमूना खोला गया'
          : 'Fictional sample loaded'
        : h
          ? 'खाली रिपोर्ट तैयार है'
          : 'Workspace cleared',
    )
  }
  function notifyOutcome(ai: boolean) {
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
  }
  function refresh() {
    session.runLocal()
    notifyOutcome(false)
  }
  async function run() {
    close()
    if (import.meta.env.MODE === 'portable' || !ready) return
    const result = await session.runRemoteAnalysis()
    if (result === 'gemini') notifyOutcome(true)
    else if (result === 'fallback' || result === 'media-only-failure') revise((v) => v + 1)
  }
  const names: Record<Panel, string> = {
    guide: h ? 'कैसे काम करता है' : 'How it works',
    directory: h ? 'सहायता निर्देशिका' : 'Help directory',
    review: h ? 'रिपोर्ट की समीक्षा' : 'Review report',
    consent: h ? 'Gemini से विश्लेषण' : 'Analyse with Gemini',
    new: h ? 'नई रिपोर्ट शुरू करें?' : 'Start a new report?',
    cases: h ? 'काल्पनिक उदाहरण' : 'Try a sample',
  }
  const hasInput = !!(state.messages.some((m) => m.trim()) || state.files.length)
  return (
    <>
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
            <button className="plain" onClick={() => setPanel('directory')}>
              <BookOpen />
              {h ? 'निर्देशिका' : 'Help directory'}
            </button>
            <button className="plain" onClick={() => setPanel('guide')}>
              <CircleHelp />
              {h ? 'कैसे काम करता है' : 'How it works'}
            </button>
          </nav>
          <div className="row right">
            <button
              className="plain lang"
              lang={h ? 'en' : 'hi'}
              onClick={() => {
                setStatus('')
                setH((v) => !v)
              }}
            >
              <Languages />
              {h ? 'English' : 'हिन्दी'}
            </button>
            <button
              className="emergency"
              aria-label={h ? 'आपातकाल 112 की जानकारी' : 'Emergency 112 information'}
              onClick={() => setPanel('directory')}
            >
              <Phone />
              <span>{h ? 'आपातकाल' : 'Emergency'}</span> 112
            </button>
          </div>
        </div>
      </header>
      <main className="container">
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
            <button className="outline" onClick={() => setPanel('cases')}>
              <Layers3 />
              {h ? 'उदाहरण देखें' : 'Try a sample'}
              <ChevronDown size={16} />
            </button>
            <button className="new" onClick={() => (hasInput ? setPanel('new') : load(-1))}>
              <Plus />
              {h ? 'नई रिपोर्ट' : 'New report'}
            </button>
          </div>
        </div>
        <div className="workspace">
          <Sources
            key={version}
            h={h}
            role={state.role}
            messages={state.messages}
            files={state.files}
            busy={state.busy}
            ready={ready}
            refresh={refresh}
            stale={!state.brief}
            ask={() => setPanel('consent')}
            error={state.errorKind ? describeGeminiError(state.errorKind, h) : ''}
            changeRole={(r) => {
              setStatus('')
              session.editRole(r)
            }}
            change={(m) => {
              setStatus('')
              session.editMessages(m)
            }}
            attach={(a) => {
              setStatus('')
              session.editFiles(a)
            }}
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
                errorMessage={state.errorKind ? describeGeminiError(state.errorKind, h) : ''}
                onRetry={ready ? () => setPanel('consent') : undefined}
                site={state.site}
                change={(nextSite) => session.setSite(nextSite)}
                review={() => setPanel('review')}
              />
            ) : (
              <Blank
                h={h}
                dirty={hasInput}
                textCount={state.messages.filter((m) => m.trim()).length}
                mediaCount={state.files.length}
                outcome={state.outcome}
                errorMessage={state.errorKind ? describeGeminiError(state.errorKind, h) : ''}
                onRetry={ready ? () => setPanel('consent') : undefined}
              />
            )}
          </div>
        </div>
        <footer className="row between">
          <span className="row">
            <LockKeyhole />
            {h
              ? 'केवल काल्पनिक उदाहरणों के लिए। कोई अनुरोध नहीं भेजा जाता।'
              : 'Use fictional data only. This demo cannot dispatch help.'}
          </span>
          <span className="row">
            <button className="plain mobile-help" onClick={() => setPanel('guide')}>
              <CircleHelp />
              {h ? 'जानकारी' : 'How it works'}
            </button>
            <button className="plain" onClick={() => setPanel('new')}>
              <RotateCcw />
              {h ? 'साफ़ करें' : 'Clear workspace'}
            </button>
          </span>
        </footer>
      </main>
      <div className="toast" role="status">
        {status}
      </div>
      {panel && (
        <Dialog title={names[panel]} close={panel === 'consent' ? cancelConsent : close} h={h}>
          {panel === 'guide' && <Guide h={h} ready={ready} />}
          {panel === 'directory' && (
            <>
              <div className="info emergency-info">
                <TriangleAlert />
                {h
                  ? 'भारत में तत्काल खतरा हो तो अभी 112 पर कॉल करें। यह डेमो कॉल नहीं करता।'
                  : 'For immediate danger in India, call 112 now. This demo cannot place calls.'}
              </div>
              <Directory h={h} />
            </>
          )}
          {panel === 'review' && state.brief && (
            <Review h={h} role={state.role} site={state.site} b={state.brief} />
          )}
          {panel === 'consent' && <Consent send={run} close={cancelConsent} h={h} />}
          {panel === 'cases' && (
            <>
              <p>
                {h
                  ? 'उदाहरण खोलने से वर्तमान विवरण बदलेंगे।'
                  : 'Choose a fictional example to replace the current draft.'}
              </p>
              <div className="examples">
                {samples.map((s, i) => (
                  <button className="outline" key={i} onClick={() => load(i)}>
                    {s.name[+h]}
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === 'new' && (
            <>
              <p>
                {h
                  ? 'सभी संदेश, फ़ाइलें और ड्राफ्ट इस पेज से हटा दिए जाएँगे।'
                  : 'This clears the messages, attachments and draft from this page.'}
              </p>
              <div className="row review-actions">
                <button className="outline" onClick={close}>
                  {h ? 'रद्द करें' : 'Cancel'}
                </button>
                <button className="primary" onClick={() => load(-1)}>
                  {h ? 'साफ़ करें' : 'Clear and start'}
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)

// QA and local App Check debug bootstrap are dev-server-only. Production builds exclude this branch.
if (import.meta.env.DEV) {
  if (devDebugEnabled && hasCoreEnv) {
    void import('./gemini.ts').then(({ ensureAppCheckDebugReady }) => ensureAppCheckDebugReady())
  }
  window.addEventListener('keydown', (e) => {
    if (
      !e.altKey ||
      e.key.toLowerCase() !== 'q' ||
      document.querySelector('#qa-control') ||
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    )
      return
    import('./quality.ts').then(({ enableCheck }) => enableCheck())
  })
}
