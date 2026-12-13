import { classifyGeminiError, type GeminiErrorKind } from './aiError.ts'
import {
  localBrief,
  type AnalysisOutcome,
  type Attachment,
  type Brief,
  type Role,
} from './report.ts'

export type SessionState = {
  messages: string[]
  files: Attachment[]
  role: Role
  site: string
  brief: Brief | null
  live: boolean
  busy: boolean
  outcome: AnalysisOutcome
  errorKind: GeminiErrorKind | null
}

export type SessionDeps = {
  runRemote: (
    messages: string[],
    files: Attachment[],
    role: Role,
    signal: AbortSignal,
  ) => Promise<Brief>
  localAnalyze?: (messages: string[]) => Brief
  classifyError?: (err: unknown, online: boolean) => GeminiErrorKind
  isOnline?: () => boolean
  onChange?: (state: SessionState) => void
}

/**
 * Coordinates analysis requests, edits, resets, cancellation, and fallback state so
 * superseded or aborted async requests can never overwrite newer inputs, labels, or files.
 */
export function createAnalysisController(initial: SessionState, deps: SessionDeps) {
  const localAnalyze = deps.localAnalyze ?? localBrief
  const classifyError = deps.classifyError ?? classifyGeminiError
  const isOnline =
    deps.isOnline ?? (() => (typeof navigator !== 'undefined' ? navigator.onLine : true))

  let state: SessionState = {
    ...initial,
    messages: [...initial.messages],
    files: [...initial.files],
  }
  let taskId = 0
  let activeAbort: AbortController | null = null

  const emit = () => {
    deps.onChange?.({
      ...state,
      messages: [...state.messages],
      files: [...state.files],
    })
  }

  const abortPending = () => {
    activeAbort?.abort()
    activeAbort = null
    taskId++
  }

  const resetAnalysis = (next: Partial<SessionState>) => {
    abortPending()
    state = {
      ...state,
      ...next,
      busy: false,
      live: false,
      errorKind: null,
      brief: null,
      outcome: 'sample',
      site: '',
    }
    emit()
  }

  return {
    getState(): SessionState {
      return {
        ...state,
        messages: [...state.messages],
        files: [...state.files],
      }
    },

    editMessages(messages: string[]) {
      resetAnalysis({ messages: [...messages] })
    },

    editFiles(files: Attachment[]) {
      resetAnalysis({ files: [...files] })
    },

    editRole(role: Role) {
      if (state.role === role) return
      resetAnalysis({ role })
    },

    setSite(site: string) {
      state = { ...state, site }
      emit()
    },

    loadWorkspace(messages: string[], role: Role, brief: Brief | null = null) {
      abortPending()
      state = {
        messages: [...messages],
        files: [],
        role,
        site: '',
        brief,
        live: false,
        busy: false,
        outcome: 'sample',
        errorKind: null,
      }
      emit()
    },

    cancelConsent() {
      state = {
        ...state,
        outcome: 'cancelled',
      }
      emit()
    },

    runLocal() {
      abortPending()
      state = {
        ...state,
        brief: localAnalyze(state.messages),
        busy: false,
        live: false,
        errorKind: null,
        outcome: 'local',
      }
      emit()
    },

    async runRemoteAnalysis(): Promise<
      'gemini' | 'fallback' | 'media-only-failure' | 'superseded' | 'busy'
    > {
      if (state.busy) return 'busy'
      abortPending()
      const controller = new AbortController()
      activeAbort = controller
      const id = taskId

      const reqMessages = [...state.messages]
      const reqFiles = [...state.files]
      const reqRole = state.role

      state = {
        ...state,
        busy: true,
        errorKind: null,
      }
      emit()

      try {
        const result = await deps.runRemote(reqMessages, reqFiles, reqRole, controller.signal)
        if (id !== taskId || controller.signal.aborted) return 'superseded'
        activeAbort = null
        state = {
          ...state,
          brief: result,
          busy: false,
          live: true,
          outcome: 'gemini',
          errorKind: null,
        }
        emit()
        return 'gemini'
      } catch (err) {
        if (id !== taskId || controller.signal.aborted) return 'superseded'
        activeAbort = null
        const kind = classifyError(err, isOnline())
        const hasText = state.messages.some((m) => m.trim())
        const nextOutcome: AnalysisOutcome = hasText ? 'fallback' : 'media-only-failure'
        state = {
          ...state,
          errorKind: kind,
          busy: false,
          live: false,
          brief: hasText ? localAnalyze(state.messages) : null,
          outcome: nextOutcome,
        }
        emit()
        return nextOutcome
      }
    },
  }
}

export async function writeClipboard(
  text: string,
  clipboard: { writeText: (s: string) => Promise<void> } | undefined = typeof navigator !==
  'undefined'
    ? navigator.clipboard
    : undefined,
): Promise<'copied' | 'manual'> {
  if (!clipboard) return 'manual'
  try {
    await clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'manual'
  }
}
