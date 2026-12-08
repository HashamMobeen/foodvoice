// User settings persisted in localStorage (this device only).
import { useCallback, useEffect, useState } from 'react'
import { config } from '../config.js'

const KEY = 'fv.settings.v1'
export const DEFAULT_SETTINGS = {
  mode: 'voice', // 'voice' (Voice-assisted) | 'touch' (Touch-only baseline)
  sortBy: 'ai', // 'ai' | 'distance' (study condition, set by researcher)
  speechRate: config.speechRate,
  speechLang: config.speechLang,
  speakReplies: true,
  largeText: false,
  highContrast: false,
  showMap: true,
  location: null, // { lat, lng, label, source: 'gps' | 'area' | 'default' }
}

function load() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function useSettings() {
  const [settings, setSettings] = useState(load)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      /* private mode: settings last for this visit only */
    }
    const root = document.documentElement
    root.classList.toggle('large-text', settings.largeText)
    root.classList.toggle('high-contrast', settings.highContrast)
  }, [settings])
  const update = useCallback((patch) => setSettings((s) => ({ ...s, ...patch })), [])
  return [settings, update]
}
