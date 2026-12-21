# @eveworld/assembly

## 0.5.2

### Patch Changes

- add eve vault web wallet sign-in

## 0.5.1

### Patch Changes

- The Airlock tab no longer fails once an airlock holds items, and shows volumes in m³: capacity, used and item volumes are nano-m³ on chain, not hundredths of a m³. Amounts too small for two decimals show more digits instead of 0. Mass items show their quantity in kg, and variants of one type are listed separately
- The `assembly-character-search-indexer` flag is renamed `sui-custom-indexer`, and with it on, a name search needs three or more characters, the shortest the indexer accepts
- With `sui-custom-indexer` on, names are searched with the indexer's new `worldCharacters` query, which every tier has
- The console no longer downloads every character to show the Controllers list, add by wallet, remove, or work out the wallet's role: those characters are read from the chain. The full list is downloaded only for a name search and, with `sui-custom-indexer` on, only when the indexer fails. A deleted character still on a manifest shows by its id, without a name, and can still be removed
- Adding a controller by name or wallet, and the wallet's role, only consider characters of the page's tenant, not of other tenants on the same tier

## 0.5.0

### Minor Changes

- Stillness (live) support: live world call packages resolve, so the grid snapshot finds the live `power` package

### Patch Changes

- Updated dependencies
  - @evefrontier/dapp-kit@0.2.0 (wallet-core 0.3.0)

## 0.4.7

### Patch Changes

- Connect wallet opens EVE Vault instead of a Slush wallet request; when EVE Vault is not installed, the button reads "Install EVE Vault" and opens its download page
- The Access tab's Add field always finds characters by name as well as by wallet address; of several characters on one wallet, only the most recent is listed
- The `assembly-controller-search` flag is replaced by `assembly-character-search-indexer`: on, names are searched on the Fenris private indexer of the world tier, falling back to the character list when the indexer fails (only live has character search)
- Adding a character whose in-game id isn't known shows an error instead of sending a transaction that fails

## 0.4.6

### Patch Changes

- Connect the in-game client wallet automatically on load; show "Connecting…" while a connect is in progress
- Fix the fuel gauge showing an extra half segment at exact fractions
- Hide the details form from controllers: editing the name, description and dapp URL needs the owner cap, so only the shell sees it
- Updated dependencies
  - @evefrontier/dapp-kit@0.2.0-alpha.4

## 0.4.5

### Patch Changes

- Updated dependencies
  - @evefrontier/dapp-kit@0.2.0-alpha.3

## 0.4.4

### Patch Changes

- update styles, add power trip feedback
- the Dapp tab loads the attached dapp whatever the grid's status; it no longer shows Interface offline

## 0.4.3

### Patch Changes

- add manifest controller support
- Updated dependencies
  - @evefrontier/dapp-kit@0.2.0-alpha.2

## 0.4.2

### Patch Changes

- update UI to latest
- Updated dependencies
  - @eveworld/ui-components@0.3.2
  - @evefrontier/dapp-kit@0.2.0

## 0.4.1

### Patch Changes

- fuel and power read correctly on world-contracts dev-v1.1.16+ grids: power in MW, fuel in kg to two decimals
- the Grid tab shows fuel burn: the fuel panel's Burn row (kg/h, the draw it burns at and how long it runs) and a note with the burn per MW-hour or why nothing burns; generators show what they burn, fuel bays what they feed, and running modules their share of the burn
- the console clock ticks every second, so fuel, the gauge and the time left count down live; the time left reads `2 h 03 m`, or `12 m 05 s` below an hour
- new flag `assembly-update-transport`, `subscription` by default or `polling`: the console updates live over the GraphQL subscription endpoint and falls back to polling when the subscription fails
- the Airlock tab lists what each airlock holds for every role, visitors included
- numbers on the console are formatted in the viewer's browser locale
- the breaker board no longer lists the power grid component under No breaker; the main breaker in the identity panel stands for it
- Updated dependencies
  - @eveworld/ui-components@0.3.1
  - @evefrontier/dapp-kit@0.2.0-alpha.1

## 0.4.0

### Minor Changes

- Breaking: `VITE_EVE_WORLD_TIER` (dev | test | uat | ptu | live) replaces `VITE_EVE_WORLD_PACKAGE_ID` in `.env`, the Docker build arg and the image workflow
- Breaking: the Dapp Index fallback is removed, with `VITE_DAPP_INDEX_URL`, its Docker build arg and the `assembly-dapp-index-fallback` flag
- the old assembly views are replaced by one screen, the grid console, which reads world-contracts entities through dapp-kit and opens without a wallet. It has no routes; its tabs are Dapp, Grid, Airlock and Access
- the console works out whether the wallet is the shell, a controller or a visitor and shows only that role's controls (see Roles and permissions in the README)
- the shell and controllers can switch the main breaker, edit the name, description and dapp URL, and add and remove controllers. The breaker and controller transactions fail at the wallet until their contract and wallet-core support lands (see Status in the README)
- each transaction reports in one toast, Sending and then Done or Failed, in place of the `EveAlert` notices; the console stays locked until the entity is refetched
- new flags: `assembly-controller-search` and `assembly-edit-without-metadata`, and, in dev and test builds, `assembly-view-as` and `assembly-show-dapp`
- MUI, Tailwind CSS, PostCSS and SVGR are dropped; everything the app draws, and `console.css`, comes from `@eveworld/ui-components`
- Updated dependencies
  - @evefrontier/dapp-kit@0.2.0-alpha.0
  - @eveworld/ui-components@0.3.0

## 0.3.10

### Patch Changes

- 1b31d17: amplify image build

## 0.3.9

### Patch Changes

- Updated dependencies
  - @eveworld/ui-components@0.2.1

## 0.3.8

### Patch Changes

- Updated dependencies
  - @evefrontier/dapp-kit@0.1.10
  - @eveworld/ui-components@0.2.1

## 0.3.7

### Patch Changes

- feature flag: dapp index

## 0.3.7

### Patch Changes

- add feature flags

## 0.3.6

### Patch Changes

- fix icon fallback

## 0.3.5

### Patch Changes

- add pagination

## 0.3.4

### Patch Changes

- apply fuel optimistic update, bump wallet-core version

## 0.3.3

### Patch Changes

- Updated dependencies
  - @evefrontier/dapp-kit@0.1.11
  - @eveworld/ui-components@0.2.1

## 0.3.2

### Patch Changes

- update wallet-core version

## 0.3.1

### Patch Changes

- use newest dapp-kit

## 0.3.0

### Minor Changes

- World api url update

### Patch Changes

- Updated dependencies
  - @eveworld/ui-components@0.2.0
  - @evefrontier/dapp-kit@0.2.0

## 0.2.2

### Patch Changes

- Update dependencies to tailwindv4

## 0.2.1

### Patch Changes

- add fast refresh
