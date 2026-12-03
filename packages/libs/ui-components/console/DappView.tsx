/**
 * Lets an attached dapp use the wallet, forms and popups. Without
 * allow-same-origin the dapp would lose its own storage and wallet
 * connection.
 */
const SANDBOX =
  'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox'

/**
 * The Dapp tab: the attached dapp in a sandboxed iframe under a blue banner
 * that says it is outside of EVE Frontier, or that the interface is offline
 * (then nothing is loaded). With no `host` (no URL), a placeholder; with a
 * host but no `src` (not https), a note that it can't be shown.
 */
const DappView = ({
  host,
  src,
  offline = false,
}: {
  /** The dapp's host, or null when the Assembly has no dapp URL. */
  host: string | null
  /** What the iframe loads, or null when the URL is not https. */
  src: string | null
  /** The grid is not online: the interface is not loaded. */
  offline?: boolean
}) => (
  <div className="dapp">
    <p className={`dapp-banner${offline ? ' off' : ''}`}>
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M6 .8 11.2 6 6 11.2.8 6Z" fill="none" stroke="currentColor" />
        <path d="M6 3.4 8.6 6 6 8.6 3.4 6Z" fill="none" stroke="currentColor" />
      </svg>
      {offline
        ? 'Interface offline'
        : 'You are interacting with interface outside of EVE Frontier'}
    </p>
    <div className="dapp-frame">
      {offline ? null : src ? (
        <iframe
          src={src}
          title={`Dapp for this Assembly: ${host}`}
          sandbox={SANDBOX}
          allow="clipboard-write"
        />
      ) : host === null ? (
        <div className="dapp-ph">
          <span className="eyebrow">Not attached</span>
          <b>No dapp</b>
          <span>This Assembly has no dapp URL. Set one in Settings.</span>
        </div>
      ) : (
        <div className="dapp-ph">
          <span className="eyebrow">Not shown</span>
          <b>{host}</b>
          <span>Only https dapps on another site can be shown here.</span>
        </div>
      )}
    </div>
  </div>
)

export default DappView
