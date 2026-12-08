import { describe, expect, it, vi } from 'vitest'

vi.mock('@evefrontier/dapp-kit', () => ({
  createLogger: () => ({ info: vi.fn(), error: vi.fn() }),
  SponsoredTransactionActions: {
    MANIFEST_ADD_CHARACTERS: 'manifest-add-characters',
    MANIFEST_REMOVE_CHARACTERS: 'manifest-remove-characters',
  },
}))

import { addController, removeController } from '../controllers'

const MANIFEST = `0x${'ab'.repeat(32)}`

describe('controller transactions', () => {
  it('adds a character to the manifest by its in-game id', async () => {
    const send = vi.fn().mockResolvedValue({ digest: '0xd1' })
    const result = await addController({
      manifestId: MANIFEST,
      keyId: '2112000308',
      sendSponsoredTransaction: send,
    })

    expect(result).toEqual({ digest: '0xd1' })
    expect(send).toHaveBeenCalledWith({
      txAction: 'manifest-add-characters',
      manifestId: MANIFEST,
      characterIds: [2112000308],
    })
  })

  it('removes a character from the manifest', async () => {
    const send = vi.fn().mockResolvedValue({ digest: '0xd2' })
    await removeController({
      manifestId: MANIFEST,
      keyId: '7',
      sendSponsoredTransaction: send,
    })

    expect(send).toHaveBeenCalledWith({
      txAction: 'manifest-remove-characters',
      manifestId: MANIFEST,
      characterIds: [7],
    })
  })

  it.each(['', '0', '-3', '1.5', 'abc'])(
    'refuses the in-game id "%s" without sending',
    async (keyId) => {
      const send = vi.fn()
      await expect(
        addController({
          manifestId: MANIFEST,
          keyId,
          sendSponsoredTransaction: send,
        }),
      ).rejects.toThrow('positive integer')
      expect(send).not.toHaveBeenCalled()
    },
  )

  it('rethrows a failed transaction', async () => {
    const send = vi.fn().mockRejectedValue(new Error('No wallet connected'))
    await expect(
      addController({
        manifestId: MANIFEST,
        keyId: '1',
        sendSponsoredTransaction: send,
      }),
    ).rejects.toThrow('No wallet connected')
  })
})
