/**
 * Structural shape of OpenFeature's in-memory flag configuration. The SDK does
 * not export its `FlagConfiguration` type publicly, so we declare the subset we
 * use; it stays assignable to `InMemoryProvider`/`putConfiguration` inputs.
 */
export type InMemoryFlagConfiguration = Record<
  string,
  {
    variants: Record<string, string | boolean | number>
    defaultVariant: string
    disabled: boolean
  }
>

/**
 * Feature-flag registry — single source of truth. Add a flag here and the
 * provider config, dev panel, and typed hook all derive from it. Mirrors the
 * GOFF (`variations` + default) shape for an easy port to the relay proxy later.
 */
export type FlagDefinition = {
  /** Human-readable description shown in the dev panel. */
  description: string
  /**
   * Variant name → value. String-valued for now, since flags are read as
   * strings (`useFlagVariant` / the dev panel). Add typed boolean/number
   * helpers alongside a wider type here if a non-string flag is needed.
   */
  variants: Record<string, string>
  /** Variant resolved by default (static evaluation). */
  defaultVariant: string
}

export const FLAG_DEFINITIONS = {
  'assembly-view-as': {
    description:
      'Dev and test builds only: show the console as a visitor, controller or shell, whatever wallet is connected. Display only; transactions still use the real wallet.',
    variants: {
      actual: 'actual',
      visitor: 'visitor',
      controller: 'controller',
      shell: 'shell',
    },
    defaultVariant: 'actual',
  },
  'sui-custom-indexer': {
    description:
      'Access tab: search character names on the Fenris private indexer of the world tier instead of the character list built from world events, for large lists; falls back to the list when the indexer fails (it is reachable only from the Fenris network today). Off (default): names are matched in that list, which is downloaded for a name search either way. A pasted full wallet address is always looked up on chain.',
    variants: { on: 'on', off: 'off' },
    defaultVariant: 'off',
  },
  'assembly-edit-without-metadata': {
    description:
      'Identity panel: show Edit details to the shell and controllers even when the Assembly has no Metadata component, starting from empty details. Saving then fails on chain, since metadata::edit needs the component.',
    variants: { on: 'on', off: 'off' },
    defaultVariant: 'off',
  },
  'assembly-update-transport': {
    description:
      'How the console keeps the Assembly up to date. subscription: refetch when the GraphQL subscription endpoint reports an inventory or power event for it, with slow polling as a backstop, falling back to polling if the subscription fails. polling: poll every 15 s only.',
    variants: { subscription: 'subscription', polling: 'polling' },
    defaultVariant: 'subscription',
  },
  'assembly-preview-power-on': {
    description:
      'Dev and test builds only: show the main breaker as off with a sample Power on case. trip: the switched-on Firm load (30 MW) exceeds what the generators make (10 MW), so Power on is disabled and says why. no-generator: the generators make nothing and nothing would trip, so Power on stays enabled under a warning. fits: the load (20 MW) fits the output (50 MW), so there is no note. Display only: Power on sends nothing while a case is previewed. The breaker shows only to the shell and controllers; pair with assembly-view-as to preview it from another wallet.',
    variants: {
      actual: 'actual',
      trip: 'trip',
      'no-generator': 'no-generator',
      fits: 'fits',
    },
    defaultVariant: 'actual',
  },
  'assembly-show-dapp': {
    description:
      'Dev and test builds only: always show the Dapp tab, even when the Assembly has no dapp URL (it then shows a placeholder).',
    variants: { on: 'on', off: 'off' },
    defaultVariant: 'off',
  },
} satisfies Record<string, FlagDefinition>

export type FlagKey = keyof typeof FLAG_DEFINITIONS

/**
 * Whether this build shows the flag panel and honours its overrides
 * (VITE_SHOW_FLAG_PANEL=true). Kept out of FlagDevPanel, which imports
 * provider.tsx: provider calls this at module load.
 */
export function isPanelEnabled(): boolean {
  return import.meta.env.VITE_SHOW_FLAG_PANEL === 'true'
}

/** Local-only overrides set through the dev panel, persisted across reloads. */
export type FlagOverrides = Partial<Record<FlagKey, string>>

const STORAGE_KEY = 'eve-frontier-flag-overrides'

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Read dev-panel overrides from localStorage; tolerant of missing/corrupt data. */
export function loadFlagOverrides(): FlagOverrides {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainObject(parsed)) return {}
    // Keep only known flags whose override is a valid variant name.
    const result: FlagOverrides = {}
    for (const [key, def] of Object.entries(FLAG_DEFINITIONS)) {
      const value = parsed[key]
      if (typeof value === 'string' && value in def.variants) {
        result[key as FlagKey] = value
      }
    }
    return result
  } catch {
    return {}
  }
}

/** Persist dev-panel overrides to localStorage. */
export function saveFlagOverrides(overrides: FlagOverrides): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides))
  } catch {
    // Ignore storage failures (private mode, quota) — flags just won't persist.
  }
}

/**
 * Build the in-memory provider's flag configuration from the registry, applying
 * any dev-panel overrides. Static evaluation resolves each flag to its
 * `defaultVariant`, so an override simply changes that default.
 */
export function buildFlagConfiguration(
  overrides: FlagOverrides = {},
): InMemoryFlagConfiguration {
  return Object.fromEntries(
    Object.entries(FLAG_DEFINITIONS).map(([key, def]) => {
      const override = overrides[key as FlagKey]
      const defaultVariant =
        override && override in def.variants ? override : def.defaultVariant
      return [key, { variants: def.variants, defaultVariant, disabled: false }]
    }),
  )
}
