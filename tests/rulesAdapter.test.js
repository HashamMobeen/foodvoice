import { describe, it, expect } from 'vitest'
import { rulesAdapter, detectLanguage } from '../src/adapters/llm/rules.js'
import { withFallback } from '../src/adapters/llm/index.js'

const parse = (t, ctx) => rulesAdapter.parse(t, ctx)

describe('rules adapter: intent + slots', () => {
  it('extracts items with quantities', async () => {
    const p = await parse('two zinger burgers and a Pepsi')
    expect(p.intent).toBe('add_items')
    expect(p.items).toEqual([
      { name: 'zinger burger', quantity: 2, modifiers: [] },
      { name: 'pepsi', quantity: 1, modifiers: [] },
    ])
  })

  it('attaches modifiers like "no onions"', async () => {
    const p = await parse('add one chicken shawarma no onions')
    expect(p.items[0]).toMatchObject({ name: 'chicken shawarma', quantity: 1, modifiers: ['no onions'] })
  })

  it('understands natural-language filters', async () => {
    const p = await parse('cheap spicy biryani, open now')
    expect(p.intent).toBe('search')
    expect(p.filters).toMatchObject({ spicy: true, openNow: true, priceLevel: 'low' })
    expect(p.filters.cuisine).toContain('biryani')
    expect(p.weights.price).toBeGreaterThan(0.15)
  })

  it('reads a budget and exclusions', async () => {
    const p = await parse('something spicy under 800, no onions')
    expect(p.filters.maxPrice).toBe(800)
    expect(p.filters.spicy).toBe(true)
    expect(p.filters.exclude).toContain('onions')
  })

  it('detects corrections with a new quantity', async () => {
    const p = await parse('no, make that three')
    expect(p.intent).toBe('correction')
    expect(p.quantity).toBe(3)
  })

  it('detects stop, undo, confirm, deny, more', async () => {
    expect((await parse('stop')).intent).toBe('stop')
    expect((await parse('undo that')).intent).toBe('undo')
    expect((await parse('yes', { pendingConfirmation: true })).intent).toBe('confirm')
    expect((await parse('no')).intent).toBe('deny')
    expect((await parse('show more')).intent).toBe('more')
  })

  it('handles Roman Urdu filters', async () => {
    const p = await parse('sasta pizza nazdeek abhi khula ho')
    expect(p.filters).toMatchObject({ priceLevel: 'low', nearMe: true, openNow: true })
    expect(p.filters.cuisine).toContain('pizza')
    expect(['roman_ur', 'mixed']).toContain(p.language)
  })

  it('is honest when it does not understand', async () => {
    const p = await parse('blorf the wibble')
    expect(p.intent).toBe('unknown')
    expect(p.unsure).toBe(true)
  })

  it('detects language', () => {
    expect(detectLanguage('cheap pizza please')).toBe('en')
    expect(detectLanguage('mujhe biryani chahiye')).not.toBe('en')
    expect(detectLanguage('مجھے بریانی چاہیے')).toBe('ur')
  })
})

describe('fallback', () => {
  it('falls back to rules when the primary adapter throws', async () => {
    const broken = { name: 'broken', parse: async () => { throw new Error('429') }, explain: async () => { throw new Error('x') } }
    const events = []
    const llm = withFallback(broken, rulesAdapter, (e) => events.push(e))
    const p = await llm.parse('cheap pizza')
    expect(p.source).toBe('rules')
    expect(p.fellBack).toBe(true)
    expect(events[0]).toMatchObject({ adapter: 'broken', method: 'parse' })
  })
})
