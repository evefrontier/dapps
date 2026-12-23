# @evefrontier/dapp-kit

## Unreleased

### Minor Changes

- `EveVaultWebWallet` signs transactions (`sui:signTransaction`) and signs and executes them (`sui:signAndExecuteTransaction`) through the vault's popup, so `useDAppKit()`'s `signTransaction` and `signAndExecuteTransaction` work without the extension. Sponsored transactions still need the extension. A vault that doesn't sign transactions yet refuses with `unsupported`
- closing the web popup while it has a transaction to execute rejects with `outcome_unknown`, not `user_rejected`: the transaction may have run

## 0.2.2

### Minor Changes

- Breaking: `parseEntity` reads inventory items as world v1 stores them, a `LinkedTable<VariantKey, Balance>` with `Balance { quantity, unit_volume, decimals }`. Before, every item had `typeId` `"[object Object]"` and `volume` `undefined`
- Breaking: `EntityInventoryItem.volume` is the stack's volume in nano-m³, as counted toward the inventory's `used`, instead of a per-unit volume. New fields: `variantId`, `decimals` (0 for items, 9 for mass in kg) and `unitVolume` (nano-m³ per item, or per kg)
- `EntityInventory` and `EntityInventoryItem` document their units: `capacity`, `used` and `volume` are nano-m³ (10^-9 m³)
- Breaking: `formatM3` converts nano-m³ to m³ (divides by 10^9, not 1000), the unit of every world volume
- Breaking: `getVolumeM3(quantity, unitVolume, decimals = 0)` returns a stack's volume in m³ as the contract computes it; before, it returned `quantity × volume` unconverted
- add `getStackVolume`: a stack's volume in nano-m³, `ceil(unitVolume × quantity / 10^decimals)`
- add `fetchCharactersById` and `useCharactersById`: characters read by object id from the chain (name, wallet, in-game id), with `withDeleted` keeping deleted characters by their in-game id
- add `fetchWalletCharacters` and `useWalletCharacters`: a wallet's characters read from the chain through the `AccessCap`s it holds, on the given tenant (default stillness), oldest first, leaving out characters the world deleted
- Breaking: `needsCharacterDirectory` is renamed `needsWalletCharacters`, and its input type `DirectoryNeedInput` is renamed `WalletCharactersNeedInput`: the role needs the wallet's characters, no longer the character directory
- add `EveVaultWebWallet` (`Eve Vault Web`), EVE Vault's web app as a Wallet Standard wallet for players without the extension, phones included. It connects and signs personal messages through the vault's `/dapp-request` popup, and answers the popup's origin handshake. It disconnects once its session expires or the vault no longer counts the site as connected. dapp-kit registers it; `registerEveVaultWebWallet` registers it in other dApps
- add `DappError` and `DappErrorCode`: the web wallet's refusals carry the same stable codes as the extension's errors
- add `getVaultWebOrigin` and `EVE_VAULT_WEB_ORIGINS` (re-exported from `@evefrontier/wallet-core` 0.3.1): the vault web app per world tier, overridden by `VITE_EVE_VAULT_WEB_ORIGIN`
- add `connectError` to `useConnection`: why the last connect failed, e.g. a `DappError` such as the web popup's `invalid_request`
- `hasEveVault` is also true when EVE Vault's web wallet is registered, which is on every tier with a vault
- `handleConnect` (and `pickConnectWallet`) connects the web wallet when neither the client wallet nor the EVE Vault extension is installed, instead of opening the EVE Vault download page; the extension still wins when both are present

### Patch Changes

- `searchIndexedCharacters` (and `useCharacterSearch` with `source: 'indexer'`) sends the Fenris private indexer's new `worldCharacters` query, which every tier has; the old `characters(search:)` query is gone from the indexer. Without `tenant` it searches stillness, not every tenant, and a query under three characters is an error
- `searchIndexedCharacters` leaves out a character that a newer one on its wallet replaces even when the search did not find the newer one, so its results no longer need checking with `resolveIndexedCharacters`
- `useEntityRole` reads the connected wallet's characters from the chain instead of downloading the character directory
- `useCharacterSearch` with `source: 'events'` downloads the character directory only once the query has text
- `fetchCharacterDirectory` (and `useCharacterDirectory` and `useCharacterSearch` with `source: 'events'`) returns only the given tenant's characters, stillness's without one; it returned those of every tenant on the tier, so a search could pick another server's character

## 0.2.1

### Minor Changes

- Breaking: remove the API left from the archived world package, which nothing in the entity model returns:
  - types: `InventoryItem`, `EphemeralInventory`, `StorageModule`, `TurretModule`, `GateModule`, `NetworkNodeModule`, `FuelResponse`, `BurnResponse`, `SolarSystem`, `SmartCharacterResponse`, `SmartAssemblyResponse`, `DetailedAssemblyResponse`, `DetailedSmartCharacterResponse` and `ActionTypes`
  - utilities: `isOwner`, `getDappUrl`, `findOwnerByAddress`, `getAdjustedBurnRate` (and `AdjustedBurnRate`; the fuel maths in `fuelBurn` and `projectGrid` replaces it), `getEnv` and `getCommonItems`
  - the deprecated `assemblyOwner` on `SmartObjectContextType` / `useSmartObject()`, always `null` since 0.2.0-alpha.0
  - the deprecated `linked_gate_id`, `energy_source_id` and `owner_cap_id` fields of `RawSuiObjectData`
- add `liveGrid`: the power grid now, for display, from the chain's projection (`power_grid::projected_snapshot`) when there is one, otherwise projected locally from the grid as last settled; with `PowerOnCheck`, what switching the grid on would meet (it would trip straight back off, or the generators make nothing). Also `LiveGrid`, `LiveGenerator`, `TimedSnapshot` and `snapshotExpiresAt`. Moved from the assembly dapp
- add `useGridSnapshot(entity, tenant)`: the chain's projection of the entity's grid, read again on every grid change, at the earliest pool run-out and on a 60 s backstop; null for a `fuelFactor` grid, on a tier with no power call package, or after a failed read. Moved from the assembly dapp
- add `manifestQueryKeys`: `byId(manifestId)`, `owned` and `member`, the key prefixes of `useEntityManifest`, `useOwnedManifests` and `useMemberManifests`, to invalidate or update them without spelling out the key shapes
- add the `@evefrontier/dapp-kit/wallet` subpath, for the wallet-standard sponsored transaction feature: `supportsSponsoredTransaction`, `getSponsoredTransactionFeature`, `walletSupportsSponsoredTransaction` and their types
- export `supportsSponsoredTransaction` from the root; it was only reachable through the wallet module

### Patch Changes

- `@evefrontier/world-sdk` minimum raised from `^1.1.23` to `^1.1.27`
- docs: `useSponsoredTransaction` lists every wallet-core 0.3.0 action with its fields, the manifest actions included
- docs: the README lists every `VITE_*` variable dapp-kit reads, no longer says `VITE_SUI_GRAPHQL_SUBSCRIPTION_URL` overrides the query endpoint, and names the real peer dependency (`@wallet-standard/ui`)
- docs: `getVolumeM3` returns litres, not m³, as it always has; the `abbreviateAddress` example shows the real output
- docs: every export has a TypeDoc category, the logger API under the new `Logging`

## 0.2.0

### Minor Changes

- `EveFrontierProvider` takes `autoConnect` (default `false`): connect the in-game EVE Frontier Client Wallet on load, even on a first visit, unless the user disconnected (remembered in the new `STORAGE_KEYS.DISCONNECTED`)
- Breaking for anyone who builds a `VaultContextType` themselves (e.g. a test mock): it has a new required `isConnecting`, true while a connect is in progress, including Mysten's session restore
- `VaultProvider` no longer reconnects on load with a non-silent `connectWallet` when `STORAGE_KEYS.CONNECTED` is set; a previous session is restored only by Mysten dapp-kit's own silent reconnect, so EVE Vault never prompts on load
- `handleConnect` and `handleDisconnect` record the connection state only when the wallet call succeeds
- add `shouldAutoConnect`, `AutoConnectState` and `WalletConnectionStatus`
- `useCharacterSearch` takes `source`: `'events'` (default) searches the character directory as before; `'indexer'` sends each query, debounced and not retried, to the Fenris private indexer, without fetching the directory
- add `searchIndexedCharacters`: searches names on the Fenris private indexer of the world tier (`getFenrisIndexerUrl`; `VITE_FENRIS_INDEXER_URL` overrides it, `FENRIS_INDEXER_URL` is the live fallback), with the in-game id from the indexer's `itemId` and only each wallet's newest character. Only the live tier's indexer has character search
- add `resolveIndexedCharacters`, which drops indexer results that a newer character on the same wallet in the directory replaces, and `withoutReplacedCharacters`
- add `resolveWorldCallPackageId`: the latest on-chain version of a world package, read from the version history of the MVR snapshot's package, so a world upgrade is called without a new dapp-kit release. A found version is reused for five minutes; a failed or empty lookup falls back to the last version found, or the snapshot's id, for 30 seconds. Concurrent callers share one lookup. The fullnode is trusted to report the package's own versions
- Breaking: `fetchProjectedSnapshot` takes a Sui gRPC client (it needs `movePackageService`; `dAppKit.getClient()` is one) and calls the latest version of the world's power package

### Patch Changes

- Connect no longer opens a Slush wallet request: `dAppKit` is created with `slushWalletConfig: null`, so Mysten's Slush web wallet is not registered
- `handleConnect` connects only the EVE Frontier Client Wallet or EVE Vault, never another wallet; with neither installed it opens the EVE Vault download page
- add `pickConnectWallet` and `EVE_VAULT_DOWNLOAD_URL`
- `searchCharacters` returns only each wallet's most recent character for a name search too, as it already did for a wallet address: an older character's name no longer matches
- `useCharacterSearch` with `source: 'indexer'` no longer reports `isLoading` while `enabled` is false, and no longer searches a directory another caller has cached
- wallet-core 0.2.1-alpha.5: sponsored-transaction verification accepts upgrades of pinned world packages
- wallet-core 0.2.1-alpha.6: Stillness (live) world types, package ids and ObjectRegistry, and its new EVE coin type
- wallet-core 0.3.0: the dev world's MVR snapshot after its upgrade
- `getWorldCallPackageId` and `tryGetWorldCallPackageId` resolve the live tier: they read the testnet MVR snapshot, where every tier's world is registered, instead of the empty mainnet one

## 0.2.0-alpha.3

### Patch Changes

- wallet-core 0.2.1-alpha.3: MVR cache for the republished dev/test worlds and for uat/ptu; `power_grid::Fuel` resolves

## 0.2.0-alpha.2

### Patch Changes

- add manifest controller support

## 0.2.0-alpha.1

### Minor Changes

- world-contracts dev-v1.1.16+ power grids: `parseEntity` reads the `bays` / `on_at_last_settled` layout into an `EntityPowerGrid` with `model: 'pools'` and `bays`, and generators gain `fuelType`, `impulseLimit` and `volatilityLimit`. dev-v1.1.11 grids read as before (`model` unset means `fuelFactor`); dev-v1.1.12 to v1.1.15 are not supported
- the fuel maths ports the v1.1.16+ `power_grid` projection: fuel pooled by type, each generator burning its pool at `usable_impulse` with output scaled by volatility, power in plain MW and fuel at 1e9 (kg), stepping through each run-out and Firm-load trip. `projectedFuel`, `fuelBurn`, `fuelBurnPerHour` and `msUntilEmpty` pick the maths by `model`
- add `projectGrid`, `burnBreakdown` (the burn per generator, fuel source and module), `normalizeMw`, `normalizeFuel`, `fuelUnit`, `powerScale`, `fuelScale`, `poolGeneratorBurn`, `generatorOutput`, `volatilityShare` and `POOLS_FUEL_SCALE`; `fromFixed` takes an optional scale; `GridSummary` values are at 10^4 for either model, with a new `fuelUnit` and `burnImpulse` (the usable impulse every burning generator shares, or null); `BurnBreakdown` gives each burning generator's usable impulse in `impulses`, and `sharedBurnImpulse` picks out the shared one
- `SmartObjectProvider` and `EveFrontierProvider` take `updateTransport`, `subscription` by default or `polling`. With `subscription`, the entity is refetched when the GraphQL subscription endpoint (`/graphql/subscriptions`, beside `/graphql`) delivers one of its inventory or power events, polling drops to a 60 s backstop, and a subscription that fails or is not served falls back to 15 s polling
- add `getSuiGraphqlSubscriptionEndpoint`, `GRAPHQL_SUBSCRIPTION_ENDPOINTS`, `backstopInterval`, `getSubscriptionBackstopInterval`, `UpdateTransport` and `SubscriptionStatus`, and bring back `getGraphqlSubscriptionAuthToken`. New env: `VITE_SUI_GRAPHQL_SUBSCRIPTION_URL` and `VITE_SUBSCRIPTION_POLLING_INTERVAL`; `VITE_GRAPHQL_SUBSCRIPTION_AUTH_TOKEN` is read again
- add the `graphql-sse` dependency

## 0.2.0-alpha.0

### Minor Changes

Breaking: dapp-kit now reads world-contracts entities and resolves world types per tier through `@evefrontier/wallet-core` 0.1.0.

- remove the API tied to the archived world package: `getAssemblyWithOwner`, `getObjectAndCharacterOwner`, `getWalletCharacters`, `getCharacterAndOwnedObjects`, `getSingletonConfigObjectByType`, `transformToAssembly`, `transformToCharacter`, `parseCharacterFromJson`, `getCharacterOwnedObjects`/`Json`, `getEnergyConfig`, `getEnergyUsageForType`, `getFuelEfficiencyConfig`, `getFuelEfficiencyForType`, `getAssemblyType`, `getEveWorldPackageId` and the `OwnerCap`/`PlayerProfile`/`EnergyConfig`/`FuelConfig` type-string getters; deprecate `getObjectOwnerAndOwnedObjectsByType`/`WithJson`
- `SmartObjectProvider` reads world entities: `useSmartObject()` exposes `entity` (parsed components, layout, power grid, inventories, actions) and `entityOwner` (AccessCap holder and Character); `assembly` and `assemblyOwner` are always `null`
- add `getEntity`, `getTableEntries`, `getObjectLatestVersion`, `getObjectOwner` and the `fetchEntity` / `parseEntity` / `fetchEntityOwner` utilities
- world types resolve through `@evefrontier/wallet-core` 0.1.0 per tier: `VITE_EVE_WORLD_TIER` (dev | test | uat | ptu | live) replaces `VITE_EVE_WORLD_PACKAGE_ID`, falling back to the tenant's `worldTier`; `getWorldType` takes package-qualified keys (`core::entity_key::EntityKey`) and an optional tenant; add `getWorldTier` and `getWorldPackageId`
- `getObjectId` derives ids from core `entity_key::EntityKey` under the tier's ObjectRegistry; `getRegistryAddress` takes an optional tenant
- remove the old-world event stream; polling, with a cheap version check per tick, is the only update source
- remove `getGraphqlSubscriptionEndpoint`, `getGraphqlSubscriptionAuthToken` and `getSuiGrpcBaseUrl`, which only served the event stream; `VITE_GRAPHQL_SUBSCRIPTION_AUTH_TOKEN` is no longer read

## 0.1.10

### Patch Changes

- regenerate mvr-cache

## 0.1.10

### Patch Changes

- use wallet-core for types, defs

## 0.1.9

### Patch Changes

- fix logger

## 0.1.8

### Patch Changes

- update test server configs

## 0.1.7

### Patch Changes

- add eve pkg ids

## 0.1.6

### Patch Changes

- add datahub tenant switching

## 0.1.5

### Patch Changes

- readme

## 0.1.4

### Patch Changes

- implement updates to update-metadata sponsored tx

## 0.1.3

### Patch Changes

- add helper for fuel efficiency calc

## 0.1.2

### Patch Changes

- add .env sui object override to smart obj context

## 0.1.1

### Patch Changes

- update supported wallets
