// React Leaflet map: origin, search radius, restaurant markers with distance.
// The map is a SUPPLEMENTARY view; the results list is the accessible primary view
// (map markers are not keyboard-focusable, so every action is also available in the list).
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, Tooltip, useMap } from 'react-leaflet'
import { useEffect } from 'react'
import 'leaflet/dist/leaflet.css'
import { getMap } from '../adapters/map/index.js'
import { formatDistance } from '../logic/geo.js'

const mapCfg = getMap()

function FlyToSelected({ selected }) {
  const map = useMap()
  useEffect(() => {
    if (selected) map.flyTo([selected.lat, selected.lng], Math.max(map.getZoom(), 15), { duration: 0.6 })
  }, [selected, map])
  return null
}

/**
 * props: origin {lat,lng,name}, radiusMeters, items [{restaurant, distanceM, rank?}],
 *        selectedId, onSelect(restaurant), highlightTop (number of top results drawn larger)
 */
export default function RestaurantMap({ origin, radiusMeters, items = [], selectedId, onSelect, highlightTop = 0 }) {
  const selected = items.find((i) => i.restaurant.id === selectedId)?.restaurant
  return (
    <section className="map-wrap" aria-label="Map of restaurants. The same restaurants are listed in the results.">
      <MapContainer center={[origin.lat, origin.lng]} zoom={mapCfg.defaultZoom} scrollWheelZoom className="map">
        <TileLayer url={mapCfg.tileUrl} attribution={mapCfg.attribution} maxZoom={mapCfg.maxZoom} />
        <Circle center={[origin.lat, origin.lng]} radius={radiusMeters} pathOptions={{ color: '#1a56db', weight: 1, fillOpacity: 0.03 }} />
        <CircleMarker center={[origin.lat, origin.lng]} radius={9} pathOptions={{ color: '#fff', weight: 3, fillColor: '#1a56db', fillOpacity: 1 }}>
          <Tooltip direction="top">You: {origin.name}</Tooltip>
        </CircleMarker>
        {items.map(({ restaurant: r, distanceM }, idx) => {
          const isSel = r.id === selectedId
          const isTop = idx < highlightTop
          return (
            <CircleMarker
              key={r.id}
              center={[r.lat, r.lng]}
              radius={isSel ? 11 : isTop ? 8 : 5}
              pathOptions={{ color: '#fff', weight: isSel ? 3 : 1, fillColor: isSel ? '#111' : isTop ? '#b3261e' : '#c4703a', fillOpacity: isTop || isSel ? 0.95 : 0.7 }}
              eventHandlers={{ click: () => onSelect?.(r) }}
            >
              <Popup>
                <strong>{isTop ? `#${idx + 1} ` : ''}{r.name}</strong>
                <br />
                {formatDistance(distanceM)} away
                {r.cuisine?.length ? <><br />{r.cuisine.join(', ')}</> : null}
              </Popup>
            </CircleMarker>
          )
        })}
        <FlyToSelected selected={selected} />
      </MapContainer>
    </section>
  )
}
