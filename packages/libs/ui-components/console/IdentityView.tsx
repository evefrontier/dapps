import { Fragment } from 'react'

/** A lamp state: running, waiting, cut at the main breaker, or off. */
export type LampState = 'on' | 'wait' | 'main' | 'off'

/** One row of the status sidebar's key-value list. */
export interface IdentityRow {
  label: string
  value: string
}

/**
 * The status sidebar, beside every tab: the STATUS tag with the grid's state,
 * the Assembly's id, name and description, its dapp link, and the key-value
 * list in `groups` (a gap between groups). The tag is blue unless the lamp is
 * on.
 */
const IdentityView = ({
  assemblyId,
  name,
  lamp,
  description,
  dapp,
  groups,
}: {
  assemblyId: string
  /** Null for an unnamed Assembly. */
  name: string | null
  lamp: { state: LampState; label: string }
  description?: string
  /** The dapp's address, shortened, and where it opens. */
  dapp?: { label: string; href: string }
  groups: IdentityRow[][]
}) => (
  <aside className="ident">
    <div className="status" data-state={lamp.state}>
      <span className="status-tag">Status</span>
      <span className="status-v">{lamp.label}</span>
    </div>

    <div className="id-head">
      <div className="code">
        Assembly ID : <span>{assemblyId}</span>
      </div>
      {name ? <h2>{name}</h2> : <h2 className="unnamed">Unnamed Assembly</h2>}
    </div>

    {description && <p className="desc">{description}</p>}

    {dapp && (
      <div className="dapp-link">
        <span className="url-tag">URL</span>
        <a
          className="lnk"
          href={dapp.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {dapp.label}
        </a>
      </div>
    )}

    <div className="kvs">
      {groups.map((rows) => (
        <dl key={rows.map((row) => row.label).join('|')} className="kv">
          {rows.map((row) => (
            <Fragment key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </Fragment>
          ))}
        </dl>
      ))}
    </div>
  </aside>
)

export default IdentityView
