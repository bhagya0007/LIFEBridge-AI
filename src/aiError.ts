// Safe, bilingual classification of AI and App Check failures without exposing secrets or tokens.
export type GeminiErrorKind =
  | 'config'
  | 'appcheck'
  | 'model'
  | 'network'
  | 'timeout'
  | 'quota'
  | 'response'
  | 'media'
  | 'unknown'

export class AppConfigError extends Error {
  readonly kind: GeminiErrorKind
  constructor(kind: GeminiErrorKind, message: string) {
    super(message)
    this.kind = kind
  }
}

const validationErrors = new Set([
  'Missing sources',
  'Unknown source or category',
  'Invalid flag',
  'Invalid evidence',
  'Invalid number',
  'Unexpected key',
])

const mediaErrors = new Set(['Unsupported file', 'File type mismatch', 'Could not read file'])

const errorText: Record<GeminiErrorKind, [string, string]> = {
  config: [
    'Firebase configuration is incomplete. Check local environment setup or use local text rules.',
    'Firebase कॉन्फ़िगरेशन अधूरा है। सेटअप जाँचें या स्थानीय टेक्स्ट नियम इस्तेमाल करें।',
  ],
  appcheck: [
    'App Check verification failed or the local debug token is not registered in Firebase Console. Register the console token and retry, or use local text rules.',
    'App Check सत्यापन विफल रहा या लोकल डिबग टोकन Firebase Console में पंजीकृत नहीं है। कंसोल टोकन जोड़ें या स्थानीय नियम इस्तेमाल करें।',
  ],
  model: [
    'Configured Gemini model is unavailable or Firebase AI Logic API is not enabled. Check the model name and project setup.',
    'चुना गया Gemini मॉडल उपलब्ध नहीं है या Firebase AI Logic API चालू नहीं है। मॉडल नाम और सेटअप जाँचें।',
  ],
  network: [
    'Network error while contacting Gemini. Check your connection and retry, or continue with local text rules.',
    'Gemini से जुड़ने में नेटवर्क समस्या आई। कनेक्शन जाँचकर फिर प्रयास करें या स्थानीय नियम इस्तेमाल करें।',
  ],
  timeout: [
    'The Gemini request timed out. Retry or review the local text brief.',
    'Gemini अनुरोध का समय समाप्त हो गया। फिर प्रयास करें या स्थानीय सारांश देखें।',
  ],
  quota: [
    'Gemini quota or rate limit was reached. Wait before retrying or continue with local text rules.',
    'Gemini कोटा या सीमा पूरी हो गई है। कुछ देर बाद प्रयास करें या स्थानीय नियम इस्तेमाल करें।',
  ],
  response: [
    'Gemini returned an unexpected or invalid response, so it was rejected. Local text rules remain available.',
    'Gemini से अमान्य या अधूरा उत्तर मिला, जिसे अस्वीकार कर दिया गया। स्थानीय टेक्स्ट नियम उपलब्ध हैं।',
  ],
  media: [
    'An attached image or audio file is unsupported or unreadable (up to 4 MB JPG, PNG, WebP, MP3, WAV, M4A, WebM or OGG).',
    'संलग्न चित्र या ऑडियो फ़ाइल समर्थित नहीं है या पढ़ी नहीं जा सकी (अधिकतम 4 MB JPG, PNG, WebP, MP3, WAV, M4A, WebM या OGG)।',
  ],
  unknown: [
    'Gemini could not complete the analysis. Retry or edit manually using local text rules.',
    'Gemini विश्लेषण पूरा नहीं हो सका। फिर प्रयास करें या स्थानीय नियम इस्तेमाल करें।',
  ],
}

type ErrorLike = {
  name?: string
  code?: string
  message?: string
  customErrorData?: { status?: number; errorDetails?: Array<{ reason?: string }> }
  customData?: { httpStatus?: number }
}

type ErrorRule = {
  kind: GeminiErrorKind
  match: (
    e: ErrorLike,
    code: string,
    msg: string,
    status: number | undefined,
    online: boolean,
    err: unknown,
  ) => boolean
}

const errorRules: ErrorRule[] = [
  {
    kind: 'media',
    match: (_e, code, msg) => mediaErrors.has(msg) || code === 'ai/invalid-content',
  },
  {
    kind: 'timeout',
    match: (e, code, msg, status) =>
      e.name === 'AbortError' ||
      code === 'appCheck/exchange-timeout' ||
      status === 408 ||
      status === 504 ||
      /timeout has expired|timed out|exchange-timeout/i.test(msg),
  },
  {
    kind: 'response',
    match: (_e, code, msg) =>
      validationErrors.has(msg) ||
      code === 'ai/parse-failed' ||
      code === 'ai/response-error' ||
      code === 'ai/invalid-schema',
  },
  {
    kind: 'config',
    match: (_e, code, msg) =>
      code === 'ai/no-api-key' ||
      code === 'ai/no-app-id' ||
      code === 'ai/no-project-id' ||
      /api[_ ]key[_ ]invalid|api key not valid|no-api-key|no-app-id|no-project-id/i.test(msg),
  },
  {
    kind: 'model',
    match: (_e, code, msg, status) =>
      code === 'ai/no-model' ||
      code === 'ai/api-not-enabled' ||
      status === 404 ||
      /model.*not found|not supported for generatecontent|api has not been used|service_disabled|invalid model/i.test(
        msg,
      ),
  },
  {
    kind: 'quota',
    match: (_e, _code, msg, status) =>
      status === 429 || /resource_exhausted|quota|rate limit|too many requests|\b429\b/i.test(msg),
  },
  {
    kind: 'appcheck',
    match: (_e, code, msg, status) =>
      (code.startsWith('appCheck/') && code !== 'appCheck/fetch-network-error') ||
      status === 401 ||
      status === 403 ||
      /app ?check|attestation|debug token|recaptcha|\b401\b|\b403\b/i.test(msg),
  },
  {
    kind: 'network',
    match: (_e, code, msg, status, online, err) =>
      !online ||
      code === 'appCheck/fetch-network-error' ||
      err instanceof TypeError ||
      /failed to fetch|networkerror|network request failed|internet disconnected|load failed/i.test(
        msg,
      ) ||
      (code === 'ai/fetch-error' && !status),
  },
]

export function classifyGeminiError(err: unknown, online = true): GeminiErrorKind {
  if (err instanceof AppConfigError) return err.kind
  if (err instanceof SyntaxError) return 'response'
  const e = (err && typeof err === 'object' ? err : {}) as ErrorLike
  const code = String(e.code || '')
  const msg = String(e.message || '')
  const status = e.customErrorData?.status ?? e.customData?.httpStatus
  return errorRules.find((r) => r.match(e, code, msg, status, online, err))?.kind ?? 'unknown'
}

export function describeGeminiError(kind: GeminiErrorKind, h: boolean): string {
  return errorText[kind][+h]
}
