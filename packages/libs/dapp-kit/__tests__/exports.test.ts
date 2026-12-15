import { describe, expect, it } from 'vitest'

/**
 * The runtime exports of each entry in package.json `exports`. Moving or
 * renaming a module must not change them; a deliberate API change updates the
 * snapshot (`vitest -u`) and goes in the changelog.
 *
 * Runtime names only: type-only exports (`LiveGrid`,
 * `SponsoredTransactionOutput`, …) are erased at build time, so this does not
 * check them, nor any export's type.
 */
const entries = {
  '.': () => import('../index'),
  './config': () => import('../config'),
  './graphql': () => import('../graphql'),
  './hooks': () => import('../hooks'),
  './providers': () => import('../providers'),
  './types': () => import('../types'),
  './utils': () => import('../utils'),
  './wallet': () => import('../wallet'),
}

describe('public exports', () => {
  for (const [entry, load] of Object.entries(entries)) {
    it(`keeps the exports of ${entry}`, async () => {
      expect(Object.keys(await load()).sort()).toMatchSnapshot()
    })
  }
})
