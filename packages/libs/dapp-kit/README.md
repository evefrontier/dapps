# @evefrontier/dapp-kit

React SDK for building EVE Frontier dApps on the Sui blockchain.

**Full API documentation (TypeDoc): [https://sui-docs.evefrontier.com/](https://sui-docs.evefrontier.com/)**

## Install

```bash
bun add @evefrontier/dapp-kit
# peer dep
bun add @wallet-standard/ui
```

> Keep your app’s versions of **react**, **@mysten/dapp-kit-core**, **@mysten/dapp-kit-react**, and **@mysten/sui** in sync with the versions used by this package to avoid type or runtime mismatches. Check `package.json` for the current ranges.

## Quick start

1. Wrap your app with `EveFrontierProvider` (requires a `QueryClient`).
2. Use `useConnection`, `useSmartObject`, `useNotification`, and `useSponsoredTransaction` as needed.

```tsx
import {
  EveFrontierProvider,
  useConnection,
  useSmartObject,
} from '@evefrontier/dapp-kit'
import { QueryClient } from '@tanstack/react-query'

const queryClient = new QueryClient()

function App() {
  return (
    <EveFrontierProvider queryClient={queryClient}>
      <MyDapp />
    </EveFrontierProvider>
  )
}

function MyDapp() {
  const { isConnected, handleConnect } = useConnection()
  const { entity, loading } = useSmartObject()
  if (!isConnected) return <button onClick={handleConnect}>Connect</button>
  if (loading) return <div>Loading...</div>
  return <div>{entity?.name}</div>
}
```

Choose the object via `VITE_OBJECT_ID` (a Sui object ID) or URL params (`?itemId=...&tenant=...`). `EveFrontierProvider` accepts an optional `updateTransport` prop (`'subscription'` | `'polling'`, default `'subscription'`).

### Environment variables

Set `VITE_EVE_WORLD_TIER` (`dev` | `test` | `uat` | `ptu` | `live`) unless every page URL carries a known `?tenant=`. Without it, the world tier is the tenant's, and with no `?tenant=` that is the default tenant's, which is **live**. Until an object is selected, the queries of the hooks that need a tier (character directory and manifests) fail, and an unknown `?tenant=` fails them too. The other variables are optional.

| Variable                               | Effect                                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `VITE_EVE_WORLD_TIER`                  | World tier (`dev` \| `test` \| `uat` \| `ptu` \| `live`); overrides the tenant's tier (see above) |
| `VITE_OBJECT_ID`                       | Sui object ID of the entity to show, instead of the `itemId` URL param                            |
| `VITE_SUI_GRAPHQL_SUBSCRIPTION_URL`    | GraphQL subscription (SSE) URL for every network; the query endpoint itself can't be overridden   |
| `VITE_GRAPHQL_SUBSCRIPTION_AUTH_TOKEN` | Bearer token sent on the subscription; the public endpoints need none                             |
| `VITE_POLLING_INTERVAL`                | Polling interval in ms without a subscription (`0` disables polling)                              |
| `VITE_SUBSCRIPTION_POLLING_INTERVAL`   | Backstop polling interval in ms while the subscription is up (`0` disables it)                    |
| `VITE_FENRIS_INDEXER_URL`              | Fenris private indexer endpoint for character search; defaults to the world tier's indexer        |
| `VITE_LOG_LEVEL`                       | `silent` \| `error` \| `warn` \| `info` \| `debug`; defaults by Vite mode                         |

### Connecting the wallet

By default, `EveFrontierProvider` only restores a previous session (Mysten dapp-kit's silent reconnect): users click a button that calls `handleConnect` the first time. Pass `autoConnect` to connect the in-game EVE Frontier Client Wallet on load, including on a first visit:

```tsx
<EveFrontierProvider queryClient={queryClient} autoConnect>
```

- Only the client wallet is connected without a click. EVE Vault, with or without `autoConnect`, is only restored silently when this browser connected before; it never shows a connect prompt on load. `handleConnect` connects the client wallet or EVE Vault only. Other Sui wallets (Slush included, which Mysten dapp-kit would otherwise register) are never used; with neither installed, `handleConnect` opens the EVE Vault download page (`EVE_VAULT_DOWNLOAD_URL`).
- `handleDisconnect` is remembered (`STORAGE_KEYS.DISCONNECTED`): the client wallet is not auto-connected again until the user connects.
- `useConnection().isConnecting` is true while a connect, including the automatic one, is in progress.

## Subpaths

Install the package once; then import only what you need via subpaths. Each subpath exports part of the root; the root exports everything.

| Subpath                           | Use when you need                             |
| --------------------------------- | --------------------------------------------- |
| `@evefrontier/dapp-kit`           | Default: providers, hooks, types, utils       |
| `@evefrontier/dapp-kit/graphql`   | GraphQL client, queries, and response types   |
| `@evefrontier/dapp-kit/types`     | Type definitions only                         |
| `@evefrontier/dapp-kit/utils`     | Utilities (parsing, transforms, config)       |
| `@evefrontier/dapp-kit/hooks`     | Hooks only                                    |
| `@evefrontier/dapp-kit/providers` | Providers only                                |
| `@evefrontier/dapp-kit/config`    | Config / dApp kit setup                       |
| `@evefrontier/dapp-kit/wallet`    | Wallet-standard sponsored transaction feature |

## More

Hooks, types, GraphQL helpers, utilities, and wallet APIs are documented at **[https://sui-docs.evefrontier.com/](https://sui-docs.evefrontier.com/)**.

## License

MIT
