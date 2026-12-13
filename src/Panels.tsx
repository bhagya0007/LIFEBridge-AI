import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Phone,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react'
import { draft, resources, type Brief, type Role } from './report.ts'
import { writeClipboard } from './session.ts'

export type Panel = 'guide' | 'directory' | 'review' | 'consent' | 'new' | 'cases'
export function Dialog({
  title,
  close,
  children,
  h,
}: {
  title: string
  close: () => void
  children: ReactNode
  h: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const origin = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (origin instanceof HTMLElement) origin.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="inside">
        <div className="row between">
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="icon" aria-label={h ? 'बंद करें' : 'Close'} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Directory({ h, items = resources }: { h: boolean; items?: typeof resources }) {
  return (
    <div className="directory">
      {items.map((r) => (
        <a key={r.url} className="row" target="_blank" href={r.url} rel="noreferrer noopener">
          <span className="round">{r.number ? <Phone /> : <BookOpen />}</span>
          <span>
            <strong>
              {r.name[+h]} {r.number && '· ' + r.number}
            </strong>
            <small>
              {r.note[+h]} · {r.origin}
            </small>
          </span>
          <ExternalLink size={16} />
        </a>
      ))}
      <small>
        {h
          ? 'स्रोत 13 दिसंबर 2026 को जाँचे गए। लिंक नई टैब में खुलते हैं।'
          : 'Listings checked 13 Dec 2026. Source links open in a new tab.'}
      </small>
    </div>
  )
}
export function Guide({ h, ready }: { h: boolean; ready: boolean }) {
  return (
    <div className="guide">
      <p>
        {h
          ? 'भारत में वास्तविक आपात स्थिति में तुरंत 112 पर कॉल करें। यह नमूना सेवा किसी को सूचना नहीं भेजती।'
          : 'For real emergencies in India, call 112 immediately. This prototype cannot contact responders.'}
      </p>
      <h3>{h ? 'जानकारी जोड़ें' : 'Add your sources'}</h3>
      <p>
        {h
          ? 'अभ्यास के लिए काल्पनिक संदेश अलग-अलग डालें। बताएँ कि आप वहाँ हैं या दूर से मदद कर रहे हैं।'
          : 'Use separate entries for fictional messages in Hindi, English or Hinglish. Say whether you are there or helping remotely.'}
      </p>
      <h3>{h ? 'दोबारा जाँचें' : 'Check the details'}</h3>
      <p>
        {h
          ? 'स्रोत की जानकारी जाँचें। संदेश भेजने वाला और घटनास्थल अलग हो सकते हैं।'
          : 'Open Evidence to check each claim. The person sending a message may be far from the scene. Suggestions can be wrong.'}
      </p>
      <h3>{h ? 'रिपोर्ट की समीक्षा करें' : 'Review before sharing'}</h3>
      <p>
        {h
          ? 'सार्वजनिक प्रति में आपका मूल संदेश और निजी विवरण नहीं होते। कॉपी करने से पहले जाँचें।'
          : 'The shareable version omits the original text and private notes. Review the preview before copying. Clear the workspace with New report.'}
      </p>
      <div className="info">
        <ShieldCheck />
        {ready
          ? h
            ? 'केवल वयस्कों के काल्पनिक अभ्यास के लिए। Gemini को भेजने से पहले अनुमति ली जाती है।'
            : 'Adults only. Gemini is optional and requires your confirmation. Use fictional inputs only.'
          : h
            ? 'स्थानीय डेमो। इंटरनेट पर कोई रिपोर्ट नहीं भेजी जाती। चित्र और ऑडियो के लिए Gemini सेटअप चाहिए।'
            : 'Local demo. Basic keyword rules cover selected cities and phrases. Attachments are preview-only until Gemini is configured. No reports are uploaded.'}
      </div>
    </div>
  )
}
export function Review({ b, h, role, site }: { b: Brief; h: boolean; role: Role; site: string }) {
  const [privateMode, setPrivate] = useState(false)
  const [edit, editDraft] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const value = (privateMode ? edit : null) ?? draft(b, h, privateMode, role, site, '')
  const preview = useRef<HTMLParagraphElement>(null)
  const draftField = useRef<HTMLTextAreaElement>(null)
  async function copy() {
    if ((await writeClipboard(value)) === 'copied') {
      setStatus('copied')
      return
    }
    if (privateMode) {
      draftField.current?.select()
      setStatus('manual')
      return
    }
    const selection = window.getSelection()
    if (preview.current && selection) {
      const r = document.createRange()
      r.selectNodeContents(preview.current)
      selection.removeAllRanges()
      selection.addRange(r)
    }
    setStatus('manual')
  }
  return (
    <>
      <div className="switch row" role="group" aria-label={h ? 'रिपोर्ट का प्रकार' : 'Report type'}>
        <button
          aria-pressed={!privateMode}
          onClick={() => {
            setPrivate(false)
            setStatus('')
          }}
        >
          <ShieldCheck />
          {h ? 'साझा प्रति' : 'Shareable'}
        </button>
        <button
          aria-pressed={privateMode}
          onClick={() => {
            setPrivate(true)
            setStatus('')
          }}
        >
          <Phone />
          {h ? 'निजी कॉल' : 'Private call'}
        </button>
      </div>
      <p className="hint">
        {privateMode
          ? h
            ? 'इसमें निजी जानकारी हो सकती है। केवल कॉल के लिए।'
            : 'May contain sensitive details. Use for a private call only.'
          : h
            ? 'मूल संदेश, सटीक पता, फ़ाइलें और निजी नोट शामिल नहीं हैं।'
            : 'Omits raw messages, exact landmarks, attachments and private notes.'}
      </p>
      {privateMode ? (
        <label className="extra">
          {h ? 'निजी ड्राफ्ट संपादित करें' : 'Edit private call draft'}
          <textarea
            ref={draftField}
            rows={7}
            maxLength={2000}
            value={value}
            onChange={(e) => {
              editDraft(e.target.value)
              setStatus('')
            }}
          />
          <small>
            {h ? 'बंद करने पर बदलाव मिटेंगे।' : 'Edits are cleared when you close this window.'}
          </small>
        </label>
      ) : null}
      <p className={'paper' + (privateMode ? ' private-print' : '')} ref={preview}>
        {value}
      </p>
      <div className="row review-actions">
        <button className="primary" disabled={!value.trim()} onClick={copy}>
          {status === 'copied' ? <Check /> : <Copy />}
          {status === 'copied' ? (h ? 'कॉपी हो गई' : 'Copied') : h ? 'कॉपी करें' : 'Copy text'}
        </button>
        <button className="outline" disabled={!value.trim()} onClick={() => window.print()}>
          <Printer />
          {h ? 'प्रिंट / PDF' : 'Print / PDF'}
        </button>
      </div>
      <small role="status">
        {status === 'manual'
          ? h
            ? 'टेक्स्ट चुनकर अपने डिवाइस से कॉपी करें।'
            : 'Use your device’s Copy command on the selected text.'
          : status === 'copied'
            ? h
              ? 'कॉपी हो गई। किसी को नहीं भेजा गया।'
              : 'Copied to clipboard. Nothing was sent.'
            : h
              ? 'यह केवल ड्राफ्ट है।'
              : 'Draft only. Nothing is sent automatically.'}
      </small>
    </>
  )
}
export function Consent({ h, send, close }: { h: boolean; send: () => void; close: () => void }) {
  return (
    <div className="guide">
      <p>
        {h
          ? 'यह डेमो भारत में वयस्कों के लिए है। केवल काल्पनिक जानकारी दें।'
          : 'This developer demo is for adults in India using fictional situations only.'}
      </p>
      <p>
        {h
          ? 'चुना गया विवरण, सभी संदेश और फ़ाइलें Firebase के माध्यम से Google Gemini को भेजे जाएँगे। निःशुल्क सेवा पर सामग्री की मानव समीक्षा हो सकती है।'
          : 'All entered source messages, attached files and your selected reporting role will go to Google Gemini through Firebase. Google may use unpaid inputs for product improvement and human review.'}
      </p>
      <p>
        {h
          ? 'वास्तविक नाम, चेहरे, पता, आवाज़ या निजी जानकारी न भेजें।'
          : 'Do not submit real names, faces, addresses, identifiable voices or private data. Use staged illustrations and synthetic recordings.'}
      </p>
      <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer">
        {h ? 'सेवा की शर्तें' : 'Gemini service terms'}
      </a>
      <div className="row review-actions">
        <button className="outline" onClick={close}>
          {h ? 'वापस' : 'Cancel'}
        </button>
        <button className="primary" onClick={send}>
          <FileText />
          {h ? 'मैं 18+ हूँ, काल्पनिक डेटा भेजें' : 'I’m 18+ · Send fictional data'}
        </button>
      </div>
    </div>
  )
}
