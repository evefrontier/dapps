import { useMemo, useSyncExternalStore } from 'react'

import {
  getManifestSnapshot,
  type Manifest,
  subscribeManifests,
} from '../../functions/manifests'

/**
 * The shell's manifests and the one attached to an Assembly. Mocked for now:
 * see functions/manifests.ts.
 *
 * @param entityId - The Assembly; undefined until it loads
 * @returns
 *   - `owned` - Every manifest the shell owns or is on
 *   - `attached` - The Assembly's main manifest, or null
 */
export function useManifests(entityId: string | undefined): {
  owned: Manifest[]
  attached: Manifest | null
} {
  const snapshot = useSyncExternalStore(subscribeManifests, getManifestSnapshot)
  return useMemo(() => {
    const id = entityId ? snapshot.attached[entityId] : undefined
    return {
      owned: snapshot.manifests,
      attached: snapshot.manifests.find((m) => m.id === id) ?? null,
    }
  }, [snapshot, entityId])
}
