// Vercel entry point: runs the same Express proxy as `npm run dev`, as a serverless function.
// vercel.json sends every /api/* request here. Keys come from Vercel's environment variables.
import { app } from '../server/index.js'

export default app
