// Pure environment and App Check eligibility rules, testable without browser or SDK globals.
export type EnvInput = Record<string, string | boolean | undefined>

export function hasCoreFirebaseConfig(env: EnvInput): boolean {
  return Boolean(
    String(env.VITE_FIREBASE_API_KEY || '').trim() &&
    String(env.VITE_FIREBASE_APP_ID || '').trim() &&
    String(env.VITE_FIREBASE_PROJECT_ID || '').trim() &&
    String(env.VITE_GEMINI_MODEL || '').trim(),
  )
}

export function isLocalDebugHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

export function canUseAppCheckDebug(env: EnvInput, isDev: boolean, hostname: string): boolean {
  return (
    isDev &&
    env.MODE !== 'portable' &&
    isLocalDebugHost(hostname) &&
    String(env.VITE_APPCHECK_DEBUG || '')
      .trim()
      .toLowerCase() === 'true'
  )
}

export function isGeminiReady(env: EnvInput, isDev: boolean, hostname: string): boolean {
  if (env.MODE === 'portable' || !hasCoreFirebaseConfig(env)) return false
  const hasSiteKey = Boolean(String(env.VITE_RECAPTCHA_SITE_KEY || '').trim())
  return hasSiteKey || canUseAppCheckDebug(env, isDev, hostname)
}
