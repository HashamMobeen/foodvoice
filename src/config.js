// FoodVoice central configuration.
// Every external service is chosen HERE. Components never import a vendor directly;
// they call the factories in src/adapters/<family>/index.js, which read this file.

const env = (typeof import.meta !== 'undefined' && import.meta.env) || {}

export const config = {
  // Adapter choices
  llm: env.VITE_LLM || 'groq', // 'groq' | 'gemini' | 'claude' | 'rules' (decision D5.1)
  llmBackup: env.VITE_LLM_BACKUP || 'rules', // optional second provider; "rules" is always last.
  // Groq itself tries gpt-oss-120b then gpt-oss-20b on the server (decision D5.6).
  stt: 'webspeech', // 'webspeech' | 'whisper'
  tts: 'browser', // 'browser'
  data: 'static', // 'static' | 'overpass' | 'googleplaces'
  map: 'leaflet', // 'leaflet'

  // Location (NUST, H-12 Islamabad)
  origin: { name: 'NUST, H-12 Islamabad', lat: 33.6425, lng: 72.993 },
  radiusMeters: 7000,

  // Results
  pageSize: 8, // cards shown before "show more"
  voiceTopN: 3, // voice reads only this many, then asks "want more?"

  // Voice
  pushToTalk: true,
  speechRate: 1.0,
  speechLang: 'en-PK',

  // Proxy (Express server holds API keys)
  apiBase: '/api',
  llmTimeoutMs: 11000, // per provider (Groq may try two models within 10 s), then the next one

  // Default ranking weights (0..1). The LLM/rules parser may override per query.
  defaultWeights: {
    distance: 0.3,
    rating: 0.2,
    price: 0.15,
    cuisine: 0.2,
    openNow: 0.1,
    history: 0.05,
  },
}

export const LLM_OPTIONS = ['gemini', 'groq', 'claude', 'rules']
export const STT_OPTIONS = ['webspeech', 'whisper']
export const DATA_OPTIONS = ['static', 'overpass', 'googleplaces']
