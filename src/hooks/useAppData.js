// Loads restaurants (via the configured data adapter) and the simulated order history.
import { useEffect, useState } from 'react'
import { getData } from '../adapters/data/index.js'
import { orderStore } from '../logic/orderHistory.js'
import { config } from '../config.js'

export function useAppData() {
  const [state, setState] = useState({ restaurants: [], history: [], loading: true, error: null })
  useEffect(() => {
    let alive = true
    getData()
      .getRestaurants()
      .then((restaurants) => {
        if (!alive) return
        const history = orderStore.load(restaurants, config.origin)
        setState({ restaurants, history, loading: false, error: null })
      })
      .catch((err) => alive && setState((s) => ({ ...s, loading: false, error: err.message })))
    return () => {
      alive = false
    }
  }, [])
  return state
}
