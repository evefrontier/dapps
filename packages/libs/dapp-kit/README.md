# @evefrontier/dapp-kit

React SDK for building EVE Frontier dApps on the Sui blockchain.

**Full API documentation (TypeDoc): [https://sui-docs.evefrontier.com/](https://sui-docs.evefrontier.com/)**

## Install

```bash
bun add @evefrontier/dapp-kit
# peer deps
bun add @tanstack/react-query react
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

Configure the world tier via `VITE_EVE_WORLD_TIER` (`dev` | `test` | `uat` | `ptu` | `live`), or override the GraphQL endpoint with `VITE_SUI_GRAPHQL_SUBSCRIPTION_URL`. Choose the object via `VITE_OBJECT_ID` (a Sui object ID) or URL params (`?itemId=...&tenant=...`). `EveFrontierProvider` accepts an optional `updateTransport` prop (`'subscription'` | `'polling'`, default `'subscription'`).

### Connecting the wallet

By default, `EveFrontierProvider` only restores a previous session (Mysten dapp-kit's silent reconnect): users click a button that calls `handleConnect` the first time. Pass `autoConnect` to connect the in-game EVE Frontier Client Wallet on load, including on a first visit:

```tsx
<EveFrontierProvider queryClient={queryClient} autoConnect>
```

- Only the client wallet is connected without a click. EVE Vault, with or without `autoConnect`, is only restored silently when this browser connected before; it never shows a connect prompt on load. `handleConnect` connects the client wallet or EVE Vault only. Other Sui wallets (Slush included, which Mysten dapp-kit would otherwise register) are never used; with neither installed, `handleConnect` opens the EVE Vault download page (`EVE_VAULT_DOWNLOAD_URL`).
- `handleDisconnect` is remembered (`STORAGE_KEYS.DISCONNECTED`): the client wallet is not auto-connected again until the user connects.
- `useConnection().isConnecting` is true while a connect, including the automatic one, is in progress.

Install the package once; then import only what you need via subpaths.

| Subpath                           | Use when you need                           |
| --------------------------------- | ------------------------------------------- |
| `@evefrontier/dapp-kit`           | Default: providers, hooks, types, utils     |
| `@evefrontier/dapp-kit/graphql`   | GraphQL client, queries, and response types |
| `@evefrontier/dapp-kit/types`     | Type definitions only                       |
| `@evefrontier/dapp-kit/utils`     | Utilities (parsing, transforms, config)     |
| `@evefrontier/dapp-kit/hooks`     | Hooks only                                  |
| `@evefrontier/dapp-kit/providers` | Providers only                              |
| `@evefrontier/dapp-kit/config`    | Config / dApp kit setup                     |

## More

Hooks, types, GraphQL helpers, utilities, and wallet APIs are documented at **[https://sui-docs.evefrontier.com/](https://sui-docs.evefrontier.com/)**.

## License

MIT
