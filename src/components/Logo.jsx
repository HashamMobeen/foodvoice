// Original FoodVoice mark: a speech bubble holding a bowl with steam/sound waves.
export default function Logo({ size = 36 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path d="M6 10a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v18a6 6 0 0 1-6 6H20l-9 8v-8h1a6 6 0 0 1-6-6z" fill="var(--brand)" />
      <path d="M13 21h22a11 7 0 0 1-22 0z" fill="var(--brand-ink)" />
      <path d="M19 17c0-2 2-2 2-4M24 17c0-2 2-2 2-4M29 17c0-2 2-2 2-4" stroke="var(--brand-ink)" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  )
}
