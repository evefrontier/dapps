import { describe, expect, it } from 'vitest'
import { DappError, DappErrorCode, toDappError } from '../errors'

describe('toDappError', () => {
  it.each(Object.values(DappErrorCode))('reads the %s code', (code) => {
    const error = toDappError(`${code}: Some text`)
    expect(error).toBeInstanceOf(DappError)
    expect(error.name).toBe('DappError')
    expect(error.code).toBe(code)
    expect(error.message).toBe('Some text')
  })

  it('keeps a colon inside the text', () => {
    expect(toDappError('user_rejected: No: not now').message).toBe(
      'No: not now',
    )
  })

  it('treats an unknown code as an internal error, keeping the whole reason', () => {
    const error = toDappError('alias_enforcement_required: Nope')
    expect(error.code).toBe(DappErrorCode.INTERNAL_ERROR)
    expect(error.message).toBe('alias_enforcement_required: Nope')
  })

  it('treats a reason without a code as an internal error', () => {
    expect(toDappError('Something broke').code).toBe(
      DappErrorCode.INTERNAL_ERROR,
    )
  })

  it('treats a missing reason as an internal error', () => {
    expect(toDappError(undefined).code).toBe(DappErrorCode.INTERNAL_ERROR)
  })
})
