// Tiny hash router (#/, #/r/<id>, #/cart, #/checkout, #/order/<id>, #/settings, #/analytics, #/help).
// Hash routes keep the browser Back button working with no extra library.
import { useEffect, useState, useCallback } from 'react'

export function parseHash(hash = '') {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const [view = 'home', id = null] = parts
  const map = { r: 'menu', order: 'status' }
  return { view: map[view] || view, id }
}

export function useHashRoute() {
  const [route, setRoute] = useState(() => parseHash(window.location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const navigate = useCallback((to) => {
    const target = to.startsWith('#') ? to : `#/${to.replace(/^\//, '')}`
    if (window.location.hash !== target) window.location.hash = target
  }, [])
  return [route, navigate]
}
