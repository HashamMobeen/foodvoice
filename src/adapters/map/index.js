// Map adapter. Only "leaflet": OpenStreetMap tiles, no API key.
// Components read tile settings from here instead of hard-coding a vendor.
import { config } from '../../config.js'

export const leafletMap = {
  name: 'leaflet',
  tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
  defaultZoom: 13,
}
const ADAPTERS = { leaflet: leafletMap }
export const getMap = (name = config.map) => ADAPTERS[name] || leafletMap
