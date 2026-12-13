import { memo, useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  ImagePlus,
  MapPin,
  MessagesSquare,
  Plus,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { type Attachment, type Role } from './report.ts'
import { inspectMedia } from './validation.ts'

type Props = {
  h: boolean
  role: Role
  changeRole: (r: Role) => void
  messages: string[]
  change: (a: string[]) => void
  files: Attachment[]
  attach: (a: Attachment[]) => void
  refresh: () => void
  ready: boolean
  ask: () => void
  busy: boolean
  error: string
  stale: boolean
}

const attachmentIds = new WeakMap<File, number>()
let nextAttachmentId = 1

function getAttachmentKey(file: File): number {
  let id = attachmentIds.get(file)
  if (id === undefined) {
    id = nextAttachmentId++
    attachmentIds.set(file, id)
  }
  return id
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB'
  return Math.max(1, Math.round(bytes / 1024)) + ' KB'
}

function primaryActionLabel(busy: boolean, ready: boolean, stale: boolean, h: boolean): string {
  if (busy) return h ? 'विश्लेषण जारी है…' : 'Analysing…'
  if (ready) return h ? 'Gemini से विश्लेषण' : 'Analyse with Gemini'
  if (stale) return h ? 'सारांश बनाएँ' : 'Build brief'
  return h ? 'सारांश अपडेट करें' : 'Update brief'
}

function Media({
  item,
  index,
  h,
  remove,
}: {
  item: Attachment
  index: number
  h: boolean
  remove: () => void
}) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const s = URL.createObjectURL(item.file)
    setUrl(s)
    return () => URL.revokeObjectURL(s)
  }, [item.file])
  const label =
    (h ? 'फ़ाइल ' : 'File ') +
    (index + 1) +
    ' · ' +
    (item.kind === 'image' ? (h ? 'चित्र' : 'Image') : h ? 'ऑडियो' : 'Audio') +
    ' · ' +
    formatBytes(item.file.size)
  return (
    <div className="row media">
      {item.kind === 'image' ? (
        <img
          decoding="async"
          alt={h ? 'चुना हुआ चित्र' : 'Selected source preview'}
          src={url || undefined}
        />
      ) : (
        <audio src={url || undefined} controls preload="metadata" />
      )}
      <div className="media-meta">
        <small>{label}</small>
        <span>{item.file.name}</span>
      </div>
      <button
        type="button"
        className="icon"
        aria-label={(h ? 'हटाएँ ' : 'Remove ') + item.file.name}
        onClick={remove}
      >
        <X />
      </button>
    </div>
  )
}

export const Sources = memo(function Sources({
  h,
  role,
  changeRole,
  messages,
  change,
  files,
  attach,
  refresh,
  ready,
  ask,
  busy,
  error,
  stale,
}: Props) {
  const [fileError, setError] = useState(false)
  const panelRef = useRef<HTMLElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const filesRef = useRef(files)
  useEffect(() => {
    filesRef.current = files
  }, [files])

  const options: [Role, string, typeof MapPin][] = [
    ['here', h ? 'घटनास्थल पर' : 'At the scene', MapPin],
    ['remote', h ? 'दूर से' : 'Remotely', Send],
    ['unsure', h ? 'पता नहीं' : 'Unsure', Radio],
  ]
  const hasText = messages.some((x) => x.trim())

  async function add(file?: File) {
    if (!file || filesRef.current.length >= 2) return
    try {
      const item = await inspectMedia(file)
      if (filesRef.current.length >= 2) return
      attach([...filesRef.current, item])
      setError(false)
    } catch {
      setError(true)
    }
  }

  return (
    <section ref={panelRef} className="card editor" aria-labelledby="sources-title">
      <div className="row between">
        <h2 className="row" id="sources-title">
          <MessagesSquare />
          {h ? 'आपके स्रोत' : 'Your sources'}
        </h2>
        <span className="quiet count">
          {messages.filter((m) => m.trim()).length + files.length} {h ? 'स्रोत' : 'added'}
        </span>
      </div>
      <div className="role-label" id="reporting">
        {h ? 'आप कहाँ से रिपोर्ट कर रहे हैं?' : 'Where are you reporting from?'}
      </div>
      <div className="row switch" role="group" aria-labelledby="reporting">
        {options.map(([v, l, Icon]) => (
          <button type="button" key={v} aria-pressed={role === v} onClick={() => changeRole(v)}>
            <Icon />
            {l}
          </button>
        ))}
      </div>
      <div ref={editor} className="text-sources">
        {messages.map((m, i) => (
          <div className="source-box" key={i}>
            <div className="row between">
              <label htmlFor={'s' + i}>
                {h ? 'संदेश' : 'Message'} {i + 1}
              </label>
              {messages.length > 1 && (
                <button
                  type="button"
                  className="icon tiny"
                  aria-label={(h ? 'संदेश हटाएँ ' : 'Remove message ') + (i + 1)}
                  onClick={() => {
                    const nextIdx = Math.max(0, i - 1)
                    change(messages.filter((_, j) => i !== j))
                    requestAnimationFrame(() =>
                      editor.current?.querySelectorAll('textarea')[nextIdx]?.focus(),
                    )
                  }}
                >
                  <Trash2 />
                </button>
              )}
            </div>
            <textarea
              id={'s' + i}
              value={m}
              rows={2}
              maxLength={1200}
              placeholder={h ? 'काल्पनिक संदेश लिखें या पेस्ट करें…' : 'Paste or type a fictional message…'}
              onChange={(e) => change(messages.map((old, j) => (j === i ? e.target.value : old)))}
            />
          </div>
        ))}
      </div>
      {files.map((a, i) => (
        <Media
          item={a}
          index={i}
          h={h}
          key={getAttachmentKey(a.file)}
          remove={() => {
            const nextCount = files.length - 1
            attach(files.filter((_, j) => j !== i))
            requestAnimationFrame(() => {
              if (nextCount > 0) {
                const target = Math.min(i, nextCount - 1)
                panelRef.current
                  ?.querySelectorAll<HTMLButtonElement>('.media button.icon')
                  [target]?.focus()
              } else {
                panelRef.current
                  ?.querySelector<HTMLInputElement>('.source-controls input[type="file"]')
                  ?.focus()
              }
            })
          }}
        />
      ))}
      <div className="row source-controls">
        <button
          type="button"
          className="plain"
          disabled={messages.length >= 4}
          onClick={() => {
            change([...messages, ''])
            requestAnimationFrame(() =>
              editor.current?.querySelectorAll('textarea')[messages.length]?.focus(),
            )
          }}
        >
          <Plus />
          {h ? 'संदेश जोड़ें' : 'Add text'}
        </button>
        {(['image', 'audio'] as const).map((mode) => (
          <label
            className={'file-control plain' + (files.length >= 2 ? ' disabled' : '')}
            key={mode}
          >
            {mode === 'image' ? <ImagePlus /> : <AudioLines />}
            {mode === 'image' ? (h ? 'चित्र' : 'Image') : h ? 'ऑडियो' : 'Audio'}
            <input
              type="file"
              aria-label={
                mode === 'image'
                  ? h
                    ? 'चित्र या स्क्रीनशॉट'
                    : 'Image or screenshot'
                  : h
                    ? 'आवाज़ की फ़ाइल'
                    : 'Audio file'
              }
              disabled={files.length >= 2}
              accept={
                mode === 'image'
                  ? 'image/jpeg,image/png,image/webp'
                  : 'audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm'
              }
              onChange={(e) => {
                add(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        ))}
      </div>
      {fileError && (
        <small role="alert" className="error">
          {h
            ? '4 MB तक की वैध चित्र या ऑडियो फ़ाइल चुनें।'
            : 'Choose a valid JPG, PNG, WebP, MP3, WAV, M4A, WebM or OGG file up to 4 MB.'}
        </small>
      )}
      {files.length > 0 && (
        <small className="notice">
          {ready
            ? h
              ? `${files.length} मीडिया फ़ाइल Gemini विश्लेषण के लिए तैयार है (स्थानीय टेक्स्ट नियमों में शामिल नहीं)।`
              : `${files.length} attachment(s) ready for Gemini analysis (excluded from local text rules).`
            : h
              ? 'केवल पूर्वावलोकन। स्थानीय विश्लेषण के लिए विवरण लिखें।'
              : 'Preview only. Describe the file in text for local analysis. Media analysis requires Gemini setup.'}
        </small>
      )}
      <div className="edit-actions">
        <button
          type="button"
          className="primary form-button"
          disabled={busy || (!hasText && !(ready && files.length))}
          onClick={ready ? ask : refresh}
        >
          {busy ? <RefreshCw className="spin" /> : <Sparkles />}
          {primaryActionLabel(busy, ready, stale, h)}
        </button>
        {ready && (
          <button
            type="button"
            className="plain local-option"
            disabled={!hasText || busy}
            onClick={refresh}
          >
            {h ? 'स्थानीय नियम इस्तेमाल करें' : 'Use local text rules instead'}
          </button>
        )}
        {error && (
          <small role="alert" className="error">
            {error}
          </small>
        )}
        <small className="privacy row">
          <ShieldCheck />
          {ready
            ? h
              ? 'सहमति के बाद ही डेटा भेजा जाता है।'
              : 'Nothing sent without your confirmation.'
            : h
              ? 'स्थानीय डेमो • केवल टेक्स्ट के नियम'
              : 'Local demo · Text rules only · No uploads'}
        </small>
      </div>
    </section>
  )
})
