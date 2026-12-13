import { memo, useCallback, useEffect, useRef, useState } from 'react'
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
  textCount?: number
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

const ROLE_OPTIONS: Array<{ value: Role; en: string; hi: string; Icon: typeof MapPin }> = [
  { value: 'here', en: 'At the scene', hi: 'घटनास्थल पर', Icon: MapPin },
  { value: 'remote', en: 'Remotely', hi: 'दूर से', Icon: Send },
  { value: 'unsure', en: 'Unsure', hi: 'पता नहीं', Icon: Radio },
]

const MEDIA_ACCEPT = {
  image: 'image/jpeg,image/png,image/webp',
  audio: 'audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm',
} as const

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

const MessageField = memo(function MessageField({
  index,
  value,
  removable,
  h,
  onEdit,
  onRemove,
}: {
  index: number
  value: string
  removable: boolean
  h: boolean
  onEdit: (index: number, nextValue: string) => void
  onRemove: (index: number) => void
}) {
  return (
    <div className="source-box">
      <div className="row between">
        <label htmlFor={'s' + index}>
          {h ? 'संदेश' : 'Message'} {index + 1}
        </label>
        {removable && (
          <button
            type="button"
            className="icon tiny"
            aria-label={(h ? 'संदेश हटाएँ ' : 'Remove message ') + (index + 1)}
            onClick={() => onRemove(index)}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <textarea
        id={'s' + index}
        value={value}
        rows={2}
        maxLength={1200}
        placeholder={h ? 'काल्पनिक संदेश लिखें या पेस्ट करें…' : 'Paste or type a fictional message…'}
        onChange={(e) => onEdit(index, e.target.value)}
      />
    </div>
  )
})

const Media = memo(function Media({
  item,
  index,
  h,
  onRemove,
}: {
  item: Attachment
  index: number
  h: boolean
  onRemove: (index: number) => void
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
        onClick={() => onRemove(index)}
      >
        <X />
      </button>
    </div>
  )
})

const MediaPickers = memo(function MediaPickers({
  h,
  disabled,
  onPick,
}: {
  h: boolean
  disabled: boolean
  onPick: (file?: File) => void
}) {
  return (
    <>
      {(['image', 'audio'] as const).map((mode) => (
        <label className={'file-control plain' + (disabled ? ' disabled' : '')} key={mode}>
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
            disabled={disabled}
            accept={MEDIA_ACCEPT[mode]}
            onChange={(e) => {
              onPick(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </label>
      ))}
    </>
  )
})

const RoleSwitch = memo(function RoleSwitch({
  h,
  role,
  onSelect,
}: {
  h: boolean
  role: Role
  onSelect: (r: Role) => void
}) {
  return (
    <>
      <div className="role-label" id="reporting">
        {h ? 'आप कहाँ से रिपोर्ट कर रहे हैं?' : 'Where are you reporting from?'}
      </div>
      <div className="row switch" role="group" aria-labelledby="reporting">
        {ROLE_OPTIONS.map(({ value, en, hi, Icon }) => (
          <button
            type="button"
            key={value}
            aria-pressed={role === value}
            onClick={() => onSelect(value)}
          >
            <Icon />
            {h ? hi : en}
          </button>
        ))}
      </div>
    </>
  )
})

const SourceSubmitFooter = memo(function SourceSubmitFooter({
  h,
  busy,
  ready,
  stale,
  hasText,
  hasFiles,
  error,
  onAsk,
  onRefresh,
}: {
  h: boolean
  busy: boolean
  ready: boolean
  stale: boolean
  hasText: boolean
  hasFiles: boolean
  error: string
  onAsk: () => void
  onRefresh: () => void
}) {
  return (
    <div className="edit-actions">
      <button
        type="button"
        className="primary form-button"
        disabled={busy || (!hasText && !(ready && hasFiles))}
        onClick={ready ? onAsk : onRefresh}
      >
        {busy ? <RefreshCw className="spin" /> : <Sparkles />}
        {primaryActionLabel(busy, ready, stale, h)}
      </button>
      {ready && (
        <button
          type="button"
          className="plain local-option"
          disabled={!hasText || busy}
          onClick={onRefresh}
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
  )
})

export const Sources = memo(function Sources({
  h,
  role,
  changeRole,
  messages,
  textCount,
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
  const messagesRef = useRef(messages)
  useEffect(() => {
    filesRef.current = files
  }, [files])
  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const activeTextCount = textCount ?? messages.filter((m) => m.trim()).length

  const add = useCallback(
    async (file?: File) => {
      if (!file || filesRef.current.length >= 2) return
      try {
        const item = await inspectMedia(file)
        if (filesRef.current.length >= 2) return
        attach([...filesRef.current, item])
        setError(false)
      } catch {
        setError(true)
      }
    },
    [attach],
  )

  const editMessageAt = useCallback(
    (index: number, nextValue: string) => {
      change(messagesRef.current.map((old, j) => (j === index ? nextValue : old)))
    },
    [change],
  )

  const removeMessageAt = useCallback(
    (index: number) => {
      const nextIdx = Math.max(0, index - 1)
      change(messagesRef.current.filter((_, j) => index !== j))
      requestAnimationFrame(() => editor.current?.querySelectorAll('textarea')[nextIdx]?.focus())
    },
    [change],
  )

  const addMessageField = useCallback(() => {
    const current = messagesRef.current
    change([...current, ''])
    requestAnimationFrame(() =>
      editor.current?.querySelectorAll('textarea')[current.length]?.focus(),
    )
  }, [change])

  const removeMediaAt = useCallback(
    (index: number) => {
      const nextCount = filesRef.current.length - 1
      attach(filesRef.current.filter((_, j) => j !== index))
      requestAnimationFrame(() => {
        if (nextCount > 0) {
          const target = Math.min(index, nextCount - 1)
          panelRef.current
            ?.querySelectorAll<HTMLButtonElement>('.media button.icon')
            [target]?.focus()
        } else {
          panelRef.current
            ?.querySelector<HTMLInputElement>('.source-controls input[type="file"]')
            ?.focus()
        }
      })
    },
    [attach],
  )

  return (
    <section ref={panelRef} className="card editor" aria-labelledby="sources-title">
      <div className="row between">
        <h2 className="row" id="sources-title">
          <MessagesSquare />
          {h ? 'आपके स्रोत' : 'Your sources'}
        </h2>
        <span className="quiet count">
          {activeTextCount + files.length} {h ? 'स्रोत' : 'added'}
        </span>
      </div>
      <RoleSwitch h={h} role={role} onSelect={changeRole} />
      <div ref={editor} className="text-sources">
        {messages.map((m, i) => (
          <MessageField
            key={i}
            index={i}
            value={m}
            removable={messages.length > 1}
            h={h}
            onEdit={editMessageAt}
            onRemove={removeMessageAt}
          />
        ))}
      </div>
      {files.map((a, i) => (
        <Media item={a} index={i} h={h} key={getAttachmentKey(a.file)} onRemove={removeMediaAt} />
      ))}
      <div className="row source-controls">
        <button
          type="button"
          className="plain"
          disabled={messages.length >= 4}
          onClick={addMessageField}
        >
          <Plus />
          {h ? 'संदेश जोड़ें' : 'Add text'}
        </button>
        <MediaPickers h={h} disabled={files.length >= 2} onPick={add} />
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
      <SourceSubmitFooter
        h={h}
        busy={busy}
        ready={ready}
        stale={stale}
        hasText={activeTextCount > 0}
        hasFiles={files.length > 0}
        error={error}
        onAsk={ask}
        onRefresh={refresh}
      />
    </section>
  )
})
