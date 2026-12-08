import { useMemo } from 'react'
import { useEntityManifest } from './useEntityManifest'
import { useSmartObject } from './useSmartObject'

/**
 * Hook for the character ids that control the selected entity: those on its
 * access list and those on its attached manifest.
 *
 * @category Hooks - Access
 * @returns
 *   - `controllers` - Character ids, or null when the entity has neither an
 *     access list nor a manifest
 *   - `isLoading` - True while an attached manifest is still loading
 */
export function useEntityControllers(): {
  controllers: string[] | null
  isLoading: boolean
} {
  const { entity } = useSmartObject()
  const manifest = useEntityManifest()
  const accessList = entity?.controllers ?? null
  const onManifest = manifest.data?.characters ?? null

  return useMemo(() => {
    const isLoading = !!entity?.manifestId && manifest.isLoading
    if (!accessList && !onManifest) return { controllers: null, isLoading }
    return {
      controllers: [...new Set([...(accessList ?? []), ...(onManifest ?? [])])],
      isLoading,
    }
  }, [entity?.manifestId, manifest.isLoading, accessList, onManifest])
}
