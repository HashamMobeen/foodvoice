import { useEffect, useRef } from 'react'
import { useFV } from '../hooks/useFoodVoice.js'
import { menuStore } from '../logic/menuGenerator.js'
import { formatDistance, distanceMeters } from '../logic/geo.js'
import OpenBadge from './OpenBadge.jsx'
import CartPanel from './CartPanel.jsx'

const SECTIONS = [
  ['main', 'Mains'],
  ['side', 'Sides'],
  ['drink', 'Drinks'],
]

export default function MenuPage() {
  const fv = useFV()
  const r = fv.currentRestaurant
  const headingRef = useRef(null)
  useEffect(() => headingRef.current?.focus({ preventScroll: true }), [r?.id])

  if (!r) {
    return (
      <section>
        <h1 tabIndex={-1} ref={headingRef}>Restaurant not found</h1>
        <p><a href="#/">Back to results</a></p>
      </section>
    )
  }
  const menu = menuStore.getMenu(r) // lazy: generated and cached on first open
  const qtyInCart = (id) =>
    fv.cart.restaurantId === r.id ? fv.cart.lines.filter((l) => l.item.id === id).reduce((n, l) => n + l.qty, 0) : 0
  const spicyWanted = fv.parsed?.filters?.spicy

  return (
    <div className="menu-layout">
      <section className="menu-page" aria-labelledby="menu-h">
        <p><a href="#/">← Back to results</a></p>
        <h1 id="menu-h" tabIndex={-1} ref={headingRef}>
          {r.name} {r.nameAlt && <span className="alt" lang="ur" dir="auto">· {r.nameAlt}</span>}
        </h1>
        <p className="meta">
          <span>{formatDistance(distanceMeters(fv.origin, r))} away</span>
          <OpenBadge hours={r.openingHours} />
          <span>{r.rating != null ? `★ ${r.rating}` : 'No rating available'}</span>
          {r.address && <span>{r.address}</span>}
          {r.phone && <span>{r.phone}</span>}
        </p>
        <p className="simulated-note" role="note">
          <strong>Sample menu (simulated).</strong> {r.name} is a real place from OpenStreetMap, but these dishes and prices
          are generated for this study
          {menu.cuisineKnown
            ? ` from a ${menu.basis.join(' / ').replace(/_/g, ' ')} template`
            : ' (its cuisine is unknown, so this is a generic menu)'}
          . No real order is sent.
        </p>

        {menu.deals.length > 0 && (
          <ul className="deals" aria-label="Deals (simulated)">
            {menu.deals.map((d) => <li key={d.id}>{d.label}</li>)}
          </ul>
        )}

        {SECTIONS.map(([cat, title]) => {
          const items = menu.items.filter((i) => i.category === cat)
          if (!items.length) return null
          return (
            <section key={cat} aria-labelledby={`sec-${cat}`}>
              <h2 id={`sec-${cat}`}>{title}</h2>
              <ul className="menu-items">
                {items.map((it) => {
                  const q = qtyInCart(it.id)
                  return (
                    <li key={it.id} className={spicyWanted && it.tags.includes('spicy') ? 'highlight' : ''}>
                      <div className="item-info">
                        <span className="item-name">{it.name}</span>
                        <span className="tags">
                          {it.tags.map((t) => <span key={t} className={`tag tag-${t}`}>{t}</span>)}
                        </span>
                      </div>
                      <span className="price">PKR {it.price}</span>
                      <div className="qty" role="group" aria-label={`Quantity of ${it.name}`}>
                        {q > 0 && (
                          <button type="button" aria-label={`Remove one ${it.name}`} onClick={() => fv.cartAction({ type: 'setQty', itemId: it.id, qty: q - 1 })}>
                            −
                          </button>
                        )}
                        {q > 0 && <span className="q">{q}</span>}
                        <button
                          type="button"
                          className="add"
                          aria-label={`Add one ${it.name}`}
                          onClick={() => fv.cartAction({ type: 'add', restaurant: r, item: it, qty: 1 })}
                        >
                          {q > 0 ? '+' : 'Add'}
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </section>
      <CartPanel compact />
    </div>
  )
}
