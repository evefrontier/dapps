# EVE Frontier Smart Assembly Base

EVE Frontier Smart Assembly Base is a client-only dapp framework designed for seamless integration with the EVE Frontier game.

## Table of Contents

1. [Project Overview](#project-overview) 🌟
2. [Dependencies](#dependencies) 🔗
3. [Roles and permissions](#roles-and-permissions) 🔑
4. [Getting Started](#getting-started) 🚀
5. [Documentation](#documentation) 📚
6. [License](#license) 📜

## Project Overview

EVE Frontier Smart Assembly Base is a client-only dapp framework designed for seamless integration with the EVE Frontier game. It provides blockchain functionality via Dapp Kit and manages blockchain-based data states efficiently. The project is built with TypeScript, React and Vite. The app holds the business logic (reading the entity, roles, flags, building what to show, sending transactions); everything it draws, and the `console.css` stylesheet, comes from `@eveworld/ui-components`, whose views take plain props.

### Dependencies

- Node.js 26.15.1 and Bun 1.4.5 (see the [root README](../../../README.md#prerequisites))
- EVE Vault on Sui testnet

## Roles and permissions

The dapp works out what the connected wallet may do with the assembly and shows only the controls for that. It does not explain the permission model on screen. This section does.

| Can                                  | Visitor | Controller | Shell |
| ------------------------------------ | :-----: | :--------: | :---: |
| See state, power, fuel and modules   |   Yes   |    Yes     |  Yes  |
| See who the shell is                 |   Yes   |    Yes     |  Yes  |
| See the controller list              |    –    |    Yes     |  Yes  |
| See airlock contents (items)         |   Yes   |    Yes     |  Yes  |
| Switch the main breaker (power grid) |    –    |    Yes     |  Yes  |
| Switch module and generator breakers |    –    |     –      |   –   |
| Edit name, description and dapp URL  |    –    |    Yes     |  Yes  |
| Add and remove controllers           |    –    |    Yes     |  Yes  |
| Remove the shell from the list       |    –    |     –      |   –   |

How the role is worked out:

- **Shell**: the connected wallet is the one holding the entity's AccessCap (`entityOwner.walletAddress` from `useSmartObject`), or, when the cap is parked on a character, the wallet bound to that character. The shell is what used to be called the owner.
- **Controller**: the wallet's character id is in the entity's access list (`entity.controllers`). Controllers are character ids, not wallets, so the wallet is first resolved to its character with `useCharacterDirectory`.
- **Visitor**: anyone else, including a session with no wallet connected. Visitors see the same screens with a lamp in place of the main breaker lever, no edit icon, and who the shell is, but no Access tab and no controller count. In the Airlock tab (shown when the assembly has an airlock, an inventory component on chain) they see the full contents of each airlock, the same as controllers and the shell.

The shell and controllers get the same console. The shell writes three things: the main breaker, the name, description and dapp URL, and the Controllers list; controllers write only the main breaker. Sections, modules, generators and airlocks are read-only for everyone, shown exactly as visitors see them; module and generator switching stays in the game. The Access tab has one Controllers list; the shell is on it in its own place, tagged Shell, and its entry has no Remove button, so the shell can never take itself off the list. Controllers are added by pasting the wallet address bound to a character, or by picking a character found by name; a pasted character id is not accepted. A wallet with no character is rejected; the character id the wallet is bound to is what reaches the access list.

The controller list is public on chain: anyone can query it. Hiding it from visitors keeps it off the dapp's screen; it does not make it private.

On chain, permissions are checked per action: each action on the entity names the requirement it checks (for example `power_grid::OperateGrid` for the main breaker). In today's world-contracts every grid operation also requires the shell (`access_cap::Owner`), so the controller column depends on the access list changing that. For now the dapp gates its controls by role alone; checking each action's on-chain requirement before showing its control is deferred until the access-list contract says which requirements controllers meet.

While the entity has a transaction in flight (`entity.inFlight`), every control is locked for everyone until it settles.

Each write reports in one toast, bottom right (full width on a phone), in words rather than a severity: Sending while the wallet signs, then Done (for example "Main breaker switched off", with the transaction's short hash and a link to it) or Failed ("Couldn't switch the main breaker off" and the error). Done closes itself after 6 s, paused while hovered or focused, and the entity is refetched as soon as it appears. Failed stays until dismissed; a raw chain error is folded under Show details, with Copy. Writes lock the console, so there is only ever one toast.

The dapp does not deposit fuel. Fuel arrives through the game's inventory-in action.

The dapp is a single screen, the grid console. It has no routes: whatever path it is opened at, it shows the console for the selected assembly. In the game client it connects to the in-game EVE Frontier Client Wallet on load, without a click (`EveFrontierProvider autoConnect`). In a browser with EVE Vault it connects only after the user clicks Connect wallet once; later visits reconnect. Until a wallet connects, or after the user disconnects, the console shows the visitor view with Connect wallet. Its tabs are Dapp (when the assembly has a dapp URL, and then open first), Grid, Airlock (when it has an inventory) and Access (the shell and controllers only; visitors never see it).

Status:

- Adding and removing controllers (the Access tab) needs the access-list contract and its sponsored actions; until then those transactions fail at the wallet.
- The main breaker is a lever for the shell and controllers: switching on is one click, cutting power needs the hold button. Its sponsored action (`set-power-grid`) is a placeholder until wallet-core supports `power_grid::set_power_grid`, so the transaction fails at the wallet for now. Module and generator breakers are display only.
- Only the shell edits the name, description and dapp URL, from the edit icon in the identity panel. Save sends all three in one `UPDATE_METADATA` transaction, since `metadata::edit` always sets them together. The dapp URL must be https (one typed without a scheme is saved as `https://…`), and clearing it removes the Dapp tab. An assembly with no Metadata component (the testnet entity, for one) has nothing to edit, so it shows no edit icon unless `assembly-edit-without-metadata` is on. Controllers don't get the edit icon, because `edit_metadata` needs the owner cap. Whether the sponsor backend's `update-metadata` handles entities is still to be confirmed.

Feature flags are switched from the flag panel, which only dev and test builds show (`VITE_SHOW_FLAG_PANEL`). Other builds ignore saved overrides, so every flag there is at its default.

Feature flags:

- `assembly-edit-without-metadata` (off by default) shows Edit details to the shell even when the assembly has no Metadata component, starting from empty details. Saving then fails on chain, since `metadata::edit` needs the component.
- `sui-custom-indexer` (off by default) picks where the Access tab's Add form searches character names. Off, names are matched in the character directory built from world events, where each name comes from the character's latest `MetadataChanged` event, so a character that has never been named can only be added by wallet. On, names of three or more characters (the indexer refuses shorter ones) are searched on the Fenris private indexer of the page's world tier (`https://sui-indexer.<tier>.priv.evefrontier.com/graphql`, or `VITE_FENRIS_INDEXER_URL` when set), filtered to the page's tenant, which stays fast for large lists; the indexer also gives each character's in-game id. The indexer is reachable only from the Fenris network today; when it fails, the directory is downloaded and the name searched there instead. Either way, of several characters on one wallet only the most recent is listed, picking a result fills in its wallet and adds exactly that character, and a pasted full wallet address is looked up on chain among that wallet's characters. The directory is downloaded only for a name search: with the flag off, once a name is typed; with it on, only when the indexer fails; the Controllers list, wallet lookup, Remove and the wallet's role read characters from the chain instead.

Dev and test builds only, where the flag panel shows:

- `assembly-view-as` renders the console as a visitor, controller or shell, whatever wallet is connected; `actual` uses the wallet's real role. The role chip then reads e.g. `shell · preview`. It changes only what is shown: transactions still go through the real wallet, and the chain checks them.
- `assembly-show-dapp` always shows the Dapp tab, even when the assembly has no dapp URL; with none, the tab shows a placeholder instead of the iframe.

## Getting Started

To get a local copy of the project up and running, follow these simple steps.

1.  **Clone the Repository**

    ```bash
    git clone https://github.com/evefrontier/eve-frontier-dapps.git
    cd eve-frontier-dapps/packages/apps/assembly
    ```

2.  **Install Packages**

    ```bash
    bun install
    ```

3.  **Set Up Environment Variables**

    Sample values are available in `.envsample`.

    Copy `.envsample` to `.env` and update the values:

    ```bash
    cp .envsample .env
    ```

    Optionally, pass a Sui object ID directly in the `.env` file:

    ```
    VITE_OBJECT_ID=
    ```

4.  **Run the Development Server**

    ```bash
    bun run dev
    ```

5.  **View the Live App**

    Visit `http://localhost:3000` in your browser to see the app in action.

### Development Commands

```bash
bun run lint          # Check for linting issues
bun run lint:fix      # Fix issues automatically
```

**Deployment**

Pushing a `dapp/v<version>` tag builds a container image per tier and architecture. See [Releasing](../../../README.md#releasing) in the root README.

### Documentation

Further documentation on the Smart Assembly Base dApp is available at the [EVE Frontier Docs](https://docs.evefrontier.com/Dapp/quick-start).

## License

This project is licensed under the MIT License. See the [LICENSE](../../../LICENSE) file for details.
