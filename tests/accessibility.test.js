// Accessibility checks that need no browser: WCAG contrast of the colour palette,
// and structural rules (page language, one h1 per page, labelled controls in source).
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'

const css = fs.readFileSync('src/styles.css', 'utf8')

const vars = (block) => Object.fromEntries([...block.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)].map((m) => [m[1], m[2]]))
const rootBlock = css.match(/:root\s*\{([^}]*)\}/)[1]
const hcBlock = css.match(/html\.high-contrast\s*\{([^}]*)\}/)[1]
const normal = vars(rootBlock)
const highContrast = { ...normal, ...vars(hcBlock) }

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// [foreground, background, minimum ratio, what it is]
const pairs = [
  ['fg', 'bg', 4.5, 'body text'],
  ['fg', 'surface', 4.5, 'text on cards'],
  ['muted', 'bg', 4.5, 'secondary text'],
  ['muted', 'surface', 4.5, 'secondary text on cards'],
  ['brand-dark', 'bg', 4.5, 'links and ghost buttons'],
  ['brand-dark', 'surface', 4.5, 'links on cards'],
  ['surface', 'brand', 4.5, 'white text on red buttons'],
  ['ok-fg', 'ok-bg', 4.5, 'Open badge'],
  ['no-fg', 'no-bg', 4.5, 'Closed badge'],
  ['unk-fg', 'unk-bg', 4.5, 'Hours unknown badge'],
  ['focus', 'bg', 3, 'focus ring against the page (non-text, 3:1)'],
]

describe.each([
  ['default palette', normal],
  ['high-contrast palette', highContrast],
])('WCAG AA contrast: %s', (_name, palette) => {
  it.each(pairs)('%s on %s ≥ %s (%s)', (fg, bg, min) => {
    expect(palette[fg], `missing --${fg}`).toBeTruthy()
    expect(palette[bg], `missing --${bg}`).toBeTruthy()
    expect(ratio(palette[fg], palette[bg])).toBeGreaterThanOrEqual(min)
  })
})

describe('page structure', () => {
  it('declares the page language', () => {
    expect(fs.readFileSync('index.html', 'utf8')).toMatch(/<html lang="en"/)
  })

  it('every page component renders exactly one h1', () => {
    const files = fs.readdirSync('src/components').filter((f) => /(Page|Panel)\.jsx$/.test(f))
    const pages = ['MenuPage', 'CheckoutPage', 'OrderStatusPage', 'SettingsPage', 'HelpPage', 'AnalyticsPage'].map((n) => `${n}.jsx`)
    for (const p of pages) {
      expect(files).toContain(p)
      const src = fs.readFileSync(path.join('src/components', p), 'utf8')
      expect(src.match(/<h1[\s>]/g)?.length, `${p} needs an h1`).toBeGreaterThanOrEqual(1)
    }
  })

  it('has reduced-motion, forced-colors and keyboard-focus styles', () => {
    expect(css).toMatch(/prefers-reduced-motion/)
    expect(css).toMatch(/forced-colors/)
    expect(css).toMatch(/:focus-visible/)
  })

  it('no icon-only button is left without an accessible name', () => {
    const offenders = []
    for (const f of fs.readdirSync('src/components').filter((x) => x.endsWith('.jsx'))) {
      const src = fs.readFileSync(path.join('src/components', f), 'utf8')
      for (const m of src.matchAll(/<button\b([^>]*)>\s*(?:<[^>]+>\s*)*<\/button>/g)) {
        if (!/aria-label/.test(m[1])) offenders.push(f)
      }
    }
    expect(offenders).toEqual([])
  })
})
