import { type ReactNode, useEffect, useRef } from 'react'

/** One row of the Controllers list. Without `onRemove`, no Remove button. */
export interface ControllerRowData {
  key: string
  name: string
  isShell: boolean
  isYou: boolean
  /** The wallet, shortened; `addressTitle` is the full one. */
  address: string
  addressTitle?: string
  onRemove?: () => void
}

/** A character found by name; `tag` marks one already on the list. */
export interface CandidateData {
  id: string
  name: string
  code: string
  wallet: string
  tag?: 'Shell' | 'Controller'
  onPick: () => void
}

/** The add form, controlled by the caller. */
export interface AddControllerForm {
  open: boolean
  onOpen: () => void
  onClose: () => void
  /** Name search is on: the label and placeholder mention names. */
  searchOn: boolean
  value: string
  onChange: (value: string) => void
  error: string | null
  /** The search result picked, shown under the field. */
  picked: { name: string; code: string } | null
  /** Search results under the field, or null to show none. */
  search: {
    status: 'loading' | 'error' | 'ready'
    candidates: CandidateData[]
    /** Shown when `candidates` is empty. Default "No matching characters". */
    emptyNote?: string
  } | null
  directoryError: boolean
  canSubmit: boolean
  onSubmit: () => void
}

/** The rows of the Controllers list, or why there are none. */
export const ControllerList = ({
  rows,
  loading,
  locked,
}: {
  rows: ControllerRowData[] | null
  loading: boolean
  /** True while a transaction is being sent or is in flight. */
  locked: boolean
}) => (
  <>
    {!rows?.length ? (
      <p className="none-note">
        {loading
          ? 'Loading controllers…'
          : rows
            ? 'No controllers.'
            : "Couldn't load controllers."}
      </p>
    ) : (
      <div className="plist">
        {rows.map((row) => (
          <div key={row.key} className="person">
            <span className="pn">
              <b>{row.name}</b>
            </span>
            <span className="pm" title={row.addressTitle}>
              {row.address}
            </span>
            <span className="act">
              {row.isYou && <span className="tag pend">You</span>}
              {row.isShell && <span className="tag on">Shell</span>}
              {row.onRemove && (
                <button
                  type="button"
                  className="rm"
                  disabled={locked}
                  onClick={row.onRemove}
                >
                  Remove
                </button>
              )}
            </span>
          </div>
        ))}
      </div>
    )}
  </>
)

/**
 * The Controllers list (in Settings) in on-chain order, tagged Shell and
 * You, with Remove where the caller allows it, and the add form (none when
 * `add` is null, for a read-only list). The caller
 * resolves and sends; this only draws and focuses the field. Null `rows`
 * means the list isn't known yet: loading, or it couldn't be loaded.
 */
const AccessView = ({
  rows,
  loading,
  locked,
  add,
  header,
}: {
  rows: ControllerRowData[] | null
  loading: boolean
  /** True while a transaction is being sent or is in flight. */
  locked: boolean
  /** Null hides the add form: the list is read-only. */
  add: AddControllerForm | null
  /** Shown under the title, above the list: the attached manifest. */
  header?: ReactNode
}) => {
  const input = useRef<HTMLInputElement>(null)
  const addOpen = add?.open

  useEffect(() => {
    if (addOpen) input.current?.focus()
  }, [addOpen])

  return (
    <div className="acc" id="SmartObject-Controllers">
      <div className="stack">
        <h3 className="ov-h">Controllers</h3>
        {header}

        <ControllerList rows={rows} loading={loading} locked={locked} />

        {add && (
          <div className="add">
            {add.open ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  add.onSubmit()
                }}
                noValidate
              >
                <label htmlFor="add-wallet">
                  {add.searchOn
                    ? 'Wallet address or character name'
                    : 'Wallet address'}
                  <input
                    id="add-wallet"
                    ref={input}
                    value={add.value}
                    placeholder={add.searchOn ? '0x… or a name' : '0x…'}
                    autoComplete="off"
                    spellCheck={false}
                    aria-invalid={!!add.error}
                    aria-describedby={
                      add.error ? 'add-wallet-error' : undefined
                    }
                    onChange={(event) => add.onChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') add.onClose()
                    }}
                  />
                </label>
                {add.picked && (
                  <p className="picked">
                    Adding <b>{add.picked.name}</b> {add.picked.code}
                  </p>
                )}
                {add.search &&
                  (add.search.status === 'loading' ? (
                    <p className="none-note">Loading characters…</p>
                  ) : add.search.status === 'error' ? (
                    <p className="err">Could not load characters.</p>
                  ) : add.search.candidates.length === 0 ? (
                    <p className="none-note">
                      {add.search.emptyNote ?? 'No matching characters'}
                    </p>
                  ) : (
                    <ul className="cands" aria-label="Matching characters">
                      {add.search.candidates.map((candidate) => (
                        <li key={candidate.id}>
                          <button
                            type="button"
                            className="cand"
                            disabled={!!candidate.tag}
                            onClick={() => {
                              candidate.onPick()
                              input.current?.focus()
                            }}
                          >
                            <span className="cn">
                              {candidate.name}
                              <i>{candidate.code}</i>
                            </span>
                            {candidate.tag && (
                              <span
                                className={`tag${candidate.tag === 'Shell' ? ' on' : ''}`}
                              >
                                {candidate.tag}
                              </span>
                            )}
                            <span className="cm">{candidate.wallet}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ))}
                {/* Both come from the same character list: say it once */}
                {add.directoryError && add.search?.status !== 'error' && (
                  <p className="err">Could not load characters.</p>
                )}
                {add.error && (
                  <p className="err" id="add-wallet-error">
                    {add.error}
                  </p>
                )}
                <div className="add-acts">
                  <button
                    type="submit"
                    className="gbtn"
                    disabled={!add.canSubmit}
                  >
                    Add · 1 transaction
                  </button>
                  <button
                    type="button"
                    className="gbtn plain"
                    onClick={add.onClose}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                className="add-open"
                disabled={locked}
                onClick={add.onOpen}
              >
                Add controller
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

export default AccessView
