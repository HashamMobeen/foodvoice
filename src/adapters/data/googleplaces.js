// Google Places adapter: OPTIONAL, NOT the default (see docs/decision-task-2-data-source.md).
// Not implemented: it needs a billing-enabled or Demo key, and Google's terms may forbid
// storing place content. Kept as a stub so the adapter slot exists if the decision changes.
export const googlePlacesData = {
  name: 'googleplaces',
  async getRestaurants() {
    throw new Error('Google Places adapter not enabled (decision D2.1 chose OpenStreetMap).')
  },
}
