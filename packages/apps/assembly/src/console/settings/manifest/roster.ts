import {
  ENTITY_MANIFEST_QUERY_KEY,
  type EntityManifest,
} from '@evefrontier/dapp-kit'
import type { QueryClient } from '@tanstack/react-query'

/** The indexer can lag the execution that just returned its digest. */
const READ_ATTEMPTS = 6
const READ_DELAY_MS = 1000

/**
 * Reads a manifest until a character is (or is no longer) on it. The indexer
 * can lag the execution that just returned its digest, so the first read
 * after an add or remove may still show the old list.
 *
 * @param read - Reads the manifest (`fetchManifest`)
 * @param present - True to wait for the character to appear, false to go
 * @returns The manifest as soon as it shows the change, or null if it never
 *   did within the attempts (or could not be read)
 */
export async function waitForRoster({
  manifestId,
  characterId,
  present,
  read,
  attempts = READ_ATTEMPTS,
  delayMs = READ_DELAY_MS,
}: {
  manifestId: string
  characterId: string
  present: boolean
  read: (manifestId: string) => Promise<EntityManifest | null>
  attempts?: number
  delayMs?: number
}): Promise<EntityManifest | null> {
  const target = characterId.toLowerCase()
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt) await new Promise((resolve) => setTimeout(resolve, delayMs))
    try {
      const manifest = await read(manifestId)
      if (
        manifest &&
        manifest.characters.some((id) => id.toLowerCase() === target) ===
          present
      ) {
        return manifest
      }
    } catch {
      // Try again; the caller falls back to a plain refetch
    }
  }
  return null
}

/**
 * Waits for the manifest query's cache to show a character on (or off) the
 * manifest, which the manifest subscription puts there when the edit's event
 * arrives. Reads nothing itself.
 *
 * @returns True once the cache shows the change; false after `timeoutMs`
 */
export function waitForCachedRoster({
  queryClient,
  manifestId,
  characterId,
  present,
  timeoutMs,
}: {
  queryClient: QueryClient
  manifestId: string
  characterId: string
  present: boolean
  timeoutMs: number
}): Promise<boolean> {
  const target = characterId.toLowerCase()
  const shows = () =>
    queryClient
      .getQueriesData<EntityManifest | null>({
        queryKey: [ENTITY_MANIFEST_QUERY_KEY, manifestId],
      })
      .some(
        ([, manifest]) =>
          !!manifest &&
          manifest.characters.some((id) => id.toLowerCase() === target) ===
            present,
      )

  return new Promise((resolve) => {
    if (shows()) return resolve(true)
    const finish = (result: boolean) => {
      clearTimeout(timer)
      unsubscribe()
      resolve(result)
    }
    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      if (shows()) finish(true)
    })
    const timer = setTimeout(() => finish(false), timeoutMs)
  })
}
