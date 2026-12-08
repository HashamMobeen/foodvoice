// "claude" LLM adapter. Talks to the Express proxy only (key stays server-side).
// Server route is a stub (HTTP 501) until Module 5, so the app falls back to "rules".
import { createRemoteAdapter } from './remote.js'

export const claudeAdapter = createRemoteAdapter('claude')
