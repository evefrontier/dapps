import {
  type EntityManifest,
  useEntityManifest,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { useMemo, useSyncExternalStore } from 'react'

import {
  getManifestSnapshot,
  type Manifest,
  subscribeManifests,
} from '../../functions/manifests'

/** The manifest as the console shows it, from what the chain says of it. */
function fromChain(manifest: EntityManifest): Manifest {
  return {
    id: manifest.id,
    name: manifest.name,
    controllers: manifest.characters.length,
  }
}

/**
 * The shell's manifests and the one attached to the selected Assembly.
 * The attached one comes from the Assembly's Policy on-chain, so it survives
 * a reload; the owned list is session-only (see functions/manifests.ts).
 *
 * @returns
 *   - `owned` - Every manifest the shell owns or is on, as known this session
 *   - `attached` - The Assembly's main manifest, or null. While its details
 *     load it is known by id alone.
 */
export function useManifests(): {
  owned: Manifest[]
  attached: Manifest | null
} {
  const { entity } = useSmartObject()
  const { data } = useEntityManifest()
  const snapshot = useSyncExternalStore(subscribeManifests, getManifestSnapshot)
  const manifestId = entity?.manifestId ?? null
  return useMemo(() => {
    if (!manifestId) return { owned: snapshot.manifests, attached: null }
    const known = snapshot.manifests.find((m) => m.id === manifestId)
    const attached =
      data && data.id === manifestId
        ? fromChain(data)
        : (known ?? { id: manifestId, name: 'Manifest', controllers: null })
    return { owned: snapshot.manifests, attached }
  }, [snapshot, manifestId, data])
}
