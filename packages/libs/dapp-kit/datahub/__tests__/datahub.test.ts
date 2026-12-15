import { describe, expect, it } from 'vitest'
import {
  DATAHUB_BY_TENANT,
  DEFAULT_TENANT,
  TenantId,
} from '../../config/constants'
import { QueryParams } from '../../config/types'
import {
  resolveDatahubHost,
  resolveTenantFromSearch,
  typeNamesFrom,
} from '../datahub'

const DEFAULT_HOST = DATAHUB_BY_TENANT[DEFAULT_TENANT]

describe('resolveTenantFromSearch (tenant resolution)', () => {
  it('returns DEFAULT_TENANT when search is empty', () => {
    expect(resolveTenantFromSearch('')).toBe(DEFAULT_TENANT)
  })

  it('returns DEFAULT_TENANT when tenant param is missing', () => {
    expect(resolveTenantFromSearch('?itemId=123')).toBe(DEFAULT_TENANT)
  })

  it('returns DEFAULT_TENANT when tenant param is blank (?tenant=)', () => {
    expect(resolveTenantFromSearch('?tenant=')).toBe(DEFAULT_TENANT)
  })

  it('trims tenant value (surrounding spaces)', () => {
    expect(resolveTenantFromSearch('?tenant=  stillness  ')).toBe(
      TenantId.STILLNESS,
    )
    expect(resolveTenantFromSearch('?tenant=tauceti  ')).toBe(TenantId.TAUCETI)
  })

  it('returns trimmed known tenant from param', () => {
    expect(resolveTenantFromSearch(`?${QueryParams.TENANT}=tauceti`)).toBe(
      TenantId.TAUCETI,
    )
    expect(resolveTenantFromSearch(`?${QueryParams.TENANT}=utopia`)).toBe(
      TenantId.UTOPIA,
    )
  })
})

describe('resolveDatahubHost (host fallback)', () => {
  it('returns DEFAULT_TENANT host for unknown tenant', () => {
    expect(resolveDatahubHost('unknown-tenant')).toBe(DEFAULT_HOST)
    expect(resolveDatahubHost('')).toBe(DEFAULT_HOST)
  })

  it('returns known host for valid tenant keys', () => {
    expect(resolveDatahubHost(TenantId.STILLNESS)).toBe(
      DATAHUB_BY_TENANT.stillness,
    )
    expect(resolveDatahubHost(TenantId.TAUCETI)).toBe(DATAHUB_BY_TENANT.tauceti)
    expect(resolveDatahubHost(TenantId.UTOPIA)).toBe(DATAHUB_BY_TENANT.utopia)
    expect(resolveDatahubHost(TenantId.TIAKI)).toBe(DATAHUB_BY_TENANT.tiaki)
    expect(resolveDatahubHost(TenantId.TETRA)).toBe(DATAHUB_BY_TENANT.tetra)
    expect(resolveDatahubHost(TenantId.TESSERACT)).toBe(
      DATAHUB_BY_TENANT.tesseract,
    )
  })
})

describe('typeNamesFrom', () => {
  it('maps each type id to its name, skipping missing and nameless answers', () => {
    expect(
      typeNamesFrom(
        ['95323', '95315', '97517'],
        [{ name: 'Command Pod' }, undefined, {}],
      ),
    ).toEqual({ '95323': 'Command Pod' })
  })
})
