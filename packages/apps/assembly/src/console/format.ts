import { formatM3, fromFixed } from '@evefrontier/dapp-kit'

/**
 * The locale numbers are shown in: the viewer's in a browser, so `1.000,00`
 * in German; en-US elsewhere (tests, scripts), so output is stable.
 */
export const displayLocale = (): string =>
  typeof window !== 'undefined' && typeof navigator !== 'undefined'
    ? (navigator.languages?.[0] ?? navigator.language ?? 'en-US')
    : 'en-US'

/** MW from a fixed-point value, up to two decimals: `150000` → `15`, `2500` → `0.25`. */
export const mw = (raw: bigint | string): string =>
  fromFixed(raw).toLocaleString(displayLocale(), { maximumFractionDigits: 2 })

/** Whole units from a fixed-point value, with grouping. */
export const units = (raw: bigint | string): string =>
  Math.round(fromFixed(raw)).toLocaleString(displayLocale())

/** kg from a fixed-point value, two decimals, with grouping: `998198` → `99.82`, `10000000` → `1,000.00`. */
export const kg = (raw: bigint | string): string =>
  fromFixed(raw).toLocaleString(displayLocale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

/** A fuel amount (fixed point, see `normalizeFuel`) in its unit's style: whole units, or kg to two decimals. */
export const fuelAmount = (
  raw: bigint | string,
  unit: 'units' | 'kg',
): string => (unit === 'kg' ? kg(raw) : units(raw))

/**
 * Up to two decimals, with grouping; two significant digits for an amount too
 * small for that, so it never shows as 0: `260.1`, `0.0012`.
 */
const amount = (n: number): string =>
  n.toLocaleString(
    displayLocale(),
    n > 0 && n < 0.005
      ? { maximumSignificantDigits: 2 }
      : { maximumFractionDigits: 2 },
  )

/** m³ from nano-m³ (world volumes): `260100000000` → `260.1`, `1245073` → `0.0012`. */
export const m3 = (raw: bigint | string): string => amount(formatM3(raw))

/** An item stack's quantity: a count, or kg for mass (which has decimals): `592000000000`, 9 → `592 kg`. */
export const stackQuantity = (quantity: string, decimals: number): string =>
  decimals === 0
    ? count(quantity)
    : `${amount(Number(quantity) / 10 ** decimals)} kg`

/** A count with grouping. */
export const count = (n: number | bigint | string): string =>
  Number(n).toLocaleString(displayLocale())

/**
 * A countdown from milliseconds, floored so it never runs ahead: `2 h 03 m`
 * from an hour up, `12 m 05 s` below it, so a once-a-second clock visibly
 * ticks. `0 m 00 s` once it has run out.
 */
export const timeLeft = (ms: number): string => {
  const seconds = Math.max(0, Math.floor(ms / 1_000))
  const pad = (n: number) => String(n).padStart(2, '0')
  if (seconds >= 3_600) {
    return `${Math.floor(seconds / 3_600)} h ${pad(Math.floor((seconds % 3_600) / 60))} m`
  }
  return `${Math.floor(seconds / 60)} m ${pad(seconds % 60)} s`
}

/** `just now`, `14 min ago`, `3 h ago` or `2 d ago`. */
export const ago = (ms: number): string => {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return `${hours} h ago`
  return `${Math.floor(hours / 24)} d ago`
}

/** A component id shown as its last six digits: `#070928`. */
export const shortCode = (id: string): string => `#${id.slice(-6)}`

/**
 * How a character is identified next to its name: its in-game id (`key.id`
 * of the world event) as `#2112000164`, or the end of its object id
 * (`#070928`) when the event had none.
 */
export const characterCode = (character: {
  keyId: string
  characterId: string
}): string =>
  character.keyId ? `#${character.keyId}` : shortCode(character.characterId)

/** Host and path of a URL, for display; the input as-is when it does not parse. */
export const hostOf = (url: string): string => {
  try {
    const u = new URL(url)
    return u.host + (u.pathname === '/' ? '' : u.pathname)
  } catch {
    return url
  }
}
