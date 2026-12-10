import type { ReactNode } from 'react'

import TabRail, { type ConsoleTab } from './TabRail'

/**
 * The grid console's frame: the top bar (role chip, wallet or Connect), then
 * either a `note` (nothing to show yet) or the body: the in-flight strip when
 * `locked`, the identity panel and the tab rail with the active tab's content.
 */
const ConsoleView = ({
  roleChip,
  wallet,
  onConnect,
  connecting = false,
  connectLabel = 'Connect wallet',
  connectTitle,
  note,
  locked,
  identity,
  tabs,
  active,
  onSelectTab,
  children,
}: {
  /** `role` is the chip's style: visitor, controller or shell. */
  roleChip: { role: string; label: string } | null
  /** The connected wallet, shortened, or null to show Connect wallet. */
  wallet: { label: string; onDisconnect: () => void } | null
  onConnect: () => void
  /** A connect is in progress: Connect wallet is disabled and says so. */
  connecting?: boolean
  /** The Connect button's text, e.g. "Install EVE Vault" when no wallet is installed. */
  connectLabel?: string
  /** The Connect button's tooltip: what clicking it does, when that isn't obvious. */
  connectTitle?: string
  /** Shown in place of the body, e.g. while the Assembly is being read. */
  note?: string
  locked?: boolean
  identity?: ReactNode
  tabs?: ConsoleTab[]
  active?: ConsoleTab
  onSelectTab?: (tab: ConsoleTab) => void
  children?: ReactNode
}) => (
  <div className="gc-page">
    <div className="gc">
      <div className="c-top">
        <div className="who">
          {roleChip && (
            <span className={`role-chip ${roleChip.role}`}>
              {roleChip.label}
            </span>
          )}
          {wallet ? (
            <button
              type="button"
              className="wallet"
              title="Disconnect"
              onClick={wallet.onDisconnect}
            >
              {wallet.label}
            </button>
          ) : (
            <button
              type="button"
              className="gbtn plain"
              title={connectTitle}
              onClick={onConnect}
              disabled={connecting}
            >
              {connecting ? 'Connecting…' : connectLabel}
            </button>
          )}
        </div>
      </div>

      {note !== undefined ? (
        <p className="note">{note}</p>
      ) : (
        <>
          {locked && (
            <div className="strip lock">
              <span className="spin" aria-hidden="true" />
              <b>Transaction in flight</b>
              <span>
                The Assembly is locked until the chain settles it. This usually
                takes a few seconds.
              </span>
            </div>
          )}
          <div className="c-body">
            {identity}
            <div className="main">
              {tabs && active && onSelectTab && (
                <TabRail tabs={tabs} active={active} onSelect={onSelectTab} />
              )}
              {children}
            </div>
          </div>
        </>
      )}
    </div>
  </div>
)

export default ConsoleView
