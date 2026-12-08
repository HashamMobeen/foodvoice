// Explicit location consent with a typed-area fallback (privacy requirement).
// GPS is only requested after the user presses the button; the position stays on this device.
import { useEffect, useRef, useState } from 'react'
import areasFile from '../../data/areas.json'
import { config } from '../config.js'
import { distanceMeters } from '../logic/geo.js'
import { logger } from '../logic/logger.js'

const AREAS = areasFile.areas
const MAX_FROM_NUST_M = 12000 // our restaurant data only covers ~7 km around NUST

export default function LocationConsent({ onChoose, onClose, asDialog = true, closeLabel = 'Cancel' }) {
  const [areaId, setAreaId] = useState('nust')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const firstRef = useRef(null)
  useEffect(() => firstRef.current?.focus({ preventScroll: true }), [])

  const pickGps = () => {
    if (!navigator.geolocation) return setMsg('Your browser cannot share location. Please choose your area instead.')
    setBusy(true)
    setMsg('Waiting for your browser’s permission prompt…')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setBusy(false)
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude }
        if (distanceMeters(config.origin, here) > MAX_FROM_NUST_M) {
          setMsg('You seem to be far from NUST. This prototype only has restaurants near NUST, so please choose an area below.')
          logger.event('location', { detail: 'gps_out_of_area' })
          return
        }
        logger.event('location', { detail: 'gps' })
        onChoose({ ...here, label: 'My current location', source: 'gps' })
      },
      (err) => {
        setBusy(false)
        setMsg(err.code === 1 ? 'Location permission was declined. That’s fine: choose your area below.' : 'Could not get your location. Please choose your area below.')
        logger.event('location', { detail: `gps_error_${err.code}` })
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }

  const pickArea = (e) => {
    e.preventDefault()
    const a = AREAS.find((x) => x.id === areaId)
    logger.event('location', { detail: `area_${a.id}` })
    onChoose({ lat: a.lat, lng: a.lng, label: a.label, source: 'area' })
  }

  const body = (
    <div className="consent">
      <h2 id="loc-h">Where should we look for food?</h2>
      <p>
        FoodVoice uses your location only to measure distance to restaurants. It is stored <strong>only on this device</strong> and never
        sent anywhere. You can change it any time in Settings.
      </p>
      <button type="button" ref={firstRef} className="primary" onClick={pickGps} disabled={busy}>
        Use my current location
      </button>
      <form onSubmit={pickArea} className="area-form">
        <label htmlFor="area">Or choose your area</label>
        <select id="area" value={areaId} onChange={(e) => setAreaId(e.target.value)}>
          {AREAS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <button type="submit">Use this area</button>
      </form>
      {msg && <p role="alert" className="msg">{msg}</p>}
      {onClose && <button type="button" className="link" onClick={onClose}>{closeLabel}</button>}
      <p className="note">Area locations: © OpenStreetMap contributors.</p>
    </div>
  )

  if (!asDialog) return body
  return (
    <div className="modal-backdrop">
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="loc-h">
        {body}
      </div>
    </div>
  )
}
