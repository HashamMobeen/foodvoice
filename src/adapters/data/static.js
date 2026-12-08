// Reads the saved, cleaned dataset. Empty until Module 2's fetch script runs.
import restaurants from '../../../data/restaurants.json'

export const staticData = {
  name: 'static',
  async getRestaurants() {
    return restaurants
  },
}
