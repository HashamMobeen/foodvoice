// Restaurant data adapter factory. Interface:
//   getRestaurants(): Promise<Restaurant[]>
//   Restaurant = { id, name, nameAlt, lat, lng, cuisine: string[], cuisineSource, openingHours, rating, amenity, address, phone, website, halal, source }
// "static" (default) reads data/restaurants.json so the demo never depends on a live API.
// "overpass" is used only by the one-time fetch script; "googleplaces" is an unused optional stub.
import { config } from '../../config.js'
import { staticData } from './static.js'
import { overpassData } from './overpass.js'
import { googlePlacesData } from './googleplaces.js'

const ADAPTERS = { static: staticData, overpass: overpassData, googleplaces: googlePlacesData }
export const getData = (name = config.data) => ADAPTERS[name] || staticData
