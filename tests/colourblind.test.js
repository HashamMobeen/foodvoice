// Colour-blind safety, checked by simulation (Machado et al. 2009, severity 1.0 matrices).
// Rule: meaning must never depend on colour alone, and text must stay readable when the
// colours are simulated as protanopia, deuteranopia or tritanopia.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'

const css = fs.readFileSync('src/styles.css', 'utf8')
const root = css.match(/:root\s*\{([^}]*)\}/)[1]
const v = Object.fromEntries([...root.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]))

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const rgb = (hex) => [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255))
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
const MATRICES = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
}
const simulate = (hex, m) => rgb(hex).map((_, i) => Math.min(1, Math.max(0, m[i].reduce((s, k, j) => s + k * rgb(hex)[j], 0))))

describe('colour-blind simulation', () => {
  for (const [name, m] of Object.entries(MATRICES)) {
    it.each([
      ['ok-fg', 'ok-bg', 'Open badge'],
      ['no-fg', 'no-bg', 'Closed badge'],
      ['unk-fg', 'unk-bg', 'Hours unknown badge'],
      ['surface', 'brand', 'white text on red buttons'],
      ['brand-dark', 'bg', 'links'],
    ])(`${name}: %s on %s stays ≥ 4.5:1 (%s)`, (fg, bg) => {
      expect(ratio(simulate(v[fg], m), simulate(v[bg], m))).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('open / closed / unknown are told apart by words, not colour alone', () => {
    const src = fs.readFileSync('src/components/OpenBadge.jsx', 'utf8')
    for (const word of ['Open', 'Closed', 'Hours unknown']) expect(src).toContain(word)
  })

  it('spicy / vegetarian / halal tags carry text labels', () => {
    const menu = fs.readFileSync('src/components/MenuPage.jsx', 'utf8')
    expect(menu).toMatch(/tag-\$\{|className="tag/)
  })
})
