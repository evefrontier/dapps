/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** World tier (dev | test | uat | ptu | live); overrides the tenant's tier */
  readonly VITE_EVE_WORLD_TIER?: string
  /** Optional smart assembly Sui object ID override */
  readonly VITE_OBJECT_ID?: string
  readonly VITE_LOG_LEVEL?: string
  /** Polling-backstop interval in ms; 0 disables it. Defaults to POLLING_INTERVAL. */
  readonly VITE_POLLING_INTERVAL?: string
  /** Backstop polling interval in ms while the subscription is up; 0 disables it. Defaults to SUBSCRIPTION_BACKSTOP_INTERVAL. */
  readonly VITE_SUBSCRIPTION_POLLING_INTERVAL?: string
  /** GraphQL subscription (SSE) URL, overriding the per-network default. */
  readonly VITE_SUI_GRAPHQL_SUBSCRIPTION_URL?: string
  /** Optional bearer token sent as the Authorization header on the subscription. */
  readonly VITE_GRAPHQL_SUBSCRIPTION_AUTH_TOKEN?: string
  /** Fenris private indexer GraphQL endpoint; defaults to the world tier's indexer */
  readonly VITE_FENRIS_INDEXER_URL?: string
  /** EVE Vault web app origin, e.g. http://localhost:3005; defaults to the world tier's vault */
  readonly VITE_EVE_VAULT_WEB_ORIGIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
