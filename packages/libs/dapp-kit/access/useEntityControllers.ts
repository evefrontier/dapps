import { useMemo } from 'react'
import { useSmartObject } from '../entity/useSmartObject'
import { useEntityManifest } from '../manifests/useEntityManifest'

/**
 * Hook for the character ids that control the selected entity: those on its
 * access list and those on its attached manifest.
 *
 * @category Hooks - Access
 * @returns
 *   - `controllers` - Character ids, or null when the entity has neither an
 *     access list nor a manifest
 *   - `isLoading` - True while an attached manifest is still loading
 *   - `error` - The manifest's load error; `controllers` then lacks its
 *     characters and must not be trusted to be complete
 */
export function useEntityControllers(): {
  controllers: string[] | null
  isLoading: boolean
  error: Error | null
} {
  const { entity } = useSmartObject()
  const manifest = useEntityManifest()
  const accessList = entity?.controllers ?? null
  const onManifest = manifest.data?.characters ?? null

  return useMemo(() => {
    const isLoading = !!entity?.manifestId && manifest.isLoading
    const error = entity?.manifestId ? manifest.error : null
    if (!accessList && !onManifest)
      return { controllers: null, isLoading, error }
    return {
      controllers: [...new Set([...(accessList ?? []), ...(onManifest ?? [])])],
      isLoading,
      error,
    }
  }, [
    entity?.manifestId,
    manifest.isLoading,
    manifest.error,
    accessList,
    onManifest,
  ])
}
