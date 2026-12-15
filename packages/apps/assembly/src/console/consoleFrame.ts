import type { EntityRole } from '@evefrontier/dapp-kit'
import type { ConsoleTab } from '@eveworld/ui-components'

/**
 * The console's tabs, in rail order: Dapp (when there is one), Overview,
 * Airlock (when there is an inventory) and Settings (writers only).
 */
export function consoleTabs({
  hasDapp,
  forceDapp,
  hasInventory,
  writer,
}: {
  hasDapp: boolean
  forceDapp: boolean
  hasInventory: boolean
  writer: boolean
}): ConsoleTab[] {
  return [
    ...(hasDapp || forceDapp ? (['dapp'] as const) : []),
    'overview',
    ...(hasInventory ? (['airlock'] as const) : []),
    ...(writer ? (['settings'] as const) : []),
  ]
}

/**
 * The top bar's role chip, or null for a visitor with no wallet. A forced
 * view (`assembly-view-as`) is always labelled, wallet or not. While the
 * role is still loading it reads "Checking access…" with no role styling,
 * rather than Visitor.
 */
export function roleChip({
  role,
  preview,
  loading = false,
  failed = false,
  connected,
}: {
  role: EntityRole
  preview: boolean
  loading?: boolean
  /** The access check failed, so the role may be lower than it is */
  failed?: boolean
  connected: boolean
}): { role: string; label: string } | null {
  if (!connected && !preview) return null
  if (loading && !preview) return { role: '', label: 'Checking access…' }
  if (failed && !preview) return { role, label: "Couldn't check access" }
  const label = preview
    ? `${role} · preview`
    : role === 'visitor'
      ? 'Visitor · read only'
      : role
  return { role, label }
}

/** What the console says before it has an Assembly to show. */
export function consoleNote({
  loading,
  error,
}: {
  loading: boolean
  error: string | null | undefined
}): string {
  if (loading) return 'Reading the Assembly…'
  if (error) return `Could not read the Assembly: ${error}`
  return 'No Assembly selected. Open this from an Assembly in the game.'
}
