import { initializeApp } from 'firebase/app'
import { getToken, initializeAppCheck, ReCaptchaEnterpriseProvider, type AppCheck } from 'firebase/app-check'
import { getAI, getGenerativeModel, GoogleAIBackend, Schema, ThinkingLevel } from 'firebase/ai'

/** Modelo rápido y económico (nivel gratuito). Gemini 2.5 ya no está disponible para proyectos nuevos. */
const MODEL_NAME = 'gemini-3.5-flash-lite'

const REQUIRED_VARS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const

export function getMissingEnvVars(): string[] {
  return REQUIRED_VARS.filter((k) => !String(import.meta.env[k] ?? '').trim())
}

let appCheck: AppCheck | null = null
let debugMode = false

let model: ReturnType<typeof getGenerativeModel> | null = null

export function getModel() {
  if (model) return model
  const missing = getMissingEnvVars()
  if (missing.length) {
    throw new Error(`Faltan variables de entorno en .env: ${missing.join(', ')}.`)
  }
  const app = initializeApp({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY.trim(),
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN.trim(),
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID.trim(),
    appId: import.meta.env.VITE_FIREBASE_APP_ID.trim(),
  })
  const siteKey = String(import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY ?? '').trim()
  if (siteKey) {
    // En desarrollo, imprime un debug token en consola para registrarlo en Firebase > App Check > Apps.
    debugMode = !!import.meta.env.DEV
    if (debugMode) {
      ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true
    }
    appCheck = initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    })
  }
  const ai = getAI(app, { backend: new GoogleAIBackend() })
  model = getGenerativeModel(ai, {
    model: MODEL_NAME,
    generationConfig: {
      responseMimeType: 'application/json',
      // Flash-Lite usa MINIMAL por defecto; separar manos requiere razonar.
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      responseSchema: Schema.object({
        properties: {
          leftHandIds: Schema.array({ items: Schema.integer() }),
          rightHandIds: Schema.array({ items: Schema.integer() }),
        },
      }),
    },
  })
  return model
}

/** Obtiene el token de App Check y, si falla, lanza un error con la causa concreta. */
export async function ensureAppCheckToken(): Promise<void> {
  getModel()
  if (!appCheck) return // sin site key: la petición va sin token
  try {
    await getToken(appCheck, false)
  } catch (err) {
    const e = err as { code?: string; message?: string }
    const code = e.code ?? ''
    const detail = e.message ?? String(err)
    if (code.includes('throttled')) {
      throw new Error('App Check bloqueó temporalmente los intentos por demasiados fallos seguidos. Espera unos minutos y recarga la página.')
    }
    if (code.includes('recaptcha')) {
      throw new Error(
        `reCAPTCHA Enterprise no pudo generar el token en ${location.hostname}: la site key es inválida o este dominio no está en la lista de dominios permitidos de la clave. Detalle: ${detail}`,
      )
    }
    if (debugMode && /403|400|fetch-status/i.test(code + detail)) {
      throw new Error(
        'El debug token de este navegador no está registrado en Firebase. Cópialo de la consola del navegador ("App Check debug token") y agrégalo en Firebase > App Check > Apps > Administrar tokens de depuración.',
      )
    }
    if (/403|fetch-status/i.test(code + detail)) {
      throw new Error(`Firebase rechazó el intercambio del token de App Check: la app web no está registrada con reCAPTCHA Enterprise en App Check, o la site key no corresponde a ella. Detalle: ${detail}`)
    }
    throw new Error(`No se pudo obtener el token de App Check. Detalle: ${detail}`)
  }
}

/** Traduce errores de Firebase AI Logic / App Check a mensajes legibles. */
export function explainAiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/404|no longer available|not found/i.test(msg)) {
    return `El modelo ${MODEL_NAME} no está disponible para este proyecto. Cambia MODEL_NAME en src/ai/firebase.ts por otro modelo vigente. Detalle: ${msg}`
  }
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(msg)) {
    return 'Cuota de Gemini agotada (nivel gratuito). Espera unos minutos o revisa los límites en Firebase.'
  }
  if (/App Check token is invalid|401/i.test(msg)) {
    if (!appCheck) {
      return 'Tu proyecto exige App Check pero la petición fue sin token: falta VITE_RECAPTCHA_ENTERPRISE_SITE_KEY en .env. Defínela y reinicia pnpm dev.'
    }
    return 'Firebase AI Logic rechazó el token de App Check (401): el token se generó pero no es válido para este proyecto. Revisa que la app web esté registrada con reCAPTCHA Enterprise en App Check y que la site key sea la de esa app.'
  }
  if (/403|permission|PERMISSION_DENIED|app.?check|API has not been used|not enabled/i.test(msg)) {
    return `Permiso denegado por Firebase AI Logic / App Check. Verifica que la API esté habilitada, que la API key tenga acceso y la configuración de App Check. Detalle: ${msg}`
  }
  return msg
}
