import type { SUI_GRAPHQL_NETWORKS } from './constants'

/** @category Types */
export type SuiGraphqlNetwork = (typeof SUI_GRAPHQL_NETWORKS)[number]

/** @category Types */
export enum QueryParams {
  ITEM_ID = 'itemId',
  TENANT = 'tenant',
}
