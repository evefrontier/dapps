import { type ReactNode, useEffect, useRef } from 'react'

/** One of the shell's manifests, in the Attach list. */
export interface ManifestOption {
  id: string
  name: string
  /** Null when not known. */
  controllers: number | null
  /** Another Assembly it is already attached to. */
  alsoOn?: string
  onPick: () => void
}

/** What the Controllers column shows while no manifest is attached. */
export type ManifestSetupData =
  | {
      step: 'empty'
      /** Both absent: a read-only note, for a controller. */
      onAttach?: () => void
      onCreate?: () => void
    }
  | {
      step: 'pick'
      /** Null while the shell's manifests load. */
      options: ManifestOption[] | null
      /** Set when reading the shell's manifests failed; they may be missing. */
      error?: { retry: () => void } | null
      onBack: () => void
    }
  | {
      step: 'create'
      name: string
      onName: (name: string) => void
      error: string | null
      canSubmit: boolean
      onSubmit: () => void
      onBack: () => void
    }

const plural = (count: number) => `${count} controller${count === 1 ? '' : 's'}`

const countNote = (count: number | null) =>
  count === null ? '' : plural(count)

/**
 * The Controllers column while no manifest is attached: nothing attached,
 * attaching one of the shell's own manifests, or creating a new one that is
 * attached as soon as it exists. Creating is only offered here, never while a
 * manifest is attached: detach it first. The caller sends.
 */
export const ManifestSetup = ({
  data,
  locked,
  children,
}: {
  data: ManifestSetupData
  /** True while a transaction is being sent or is in flight. */
  locked: boolean
  /** Shown under the setup: the controllers the Assembly already has. */
  children?: ReactNode
}) => {
  const input = useRef<HTMLInputElement>(null)
  const creating = data.step === 'create'

  useEffect(() => {
    if (creating) input.current?.focus()
  }, [creating])

  return (
    <div className="acc" id="SmartObject-Controllers">
      <div className="stack">
        <h3 className="ov-h">Controllers</h3>

        {data.step === 'empty' && (
          <div className="mf-empty">
            <p className="mf-title">No manifest attached</p>
            <p className="none-note">
              {data.onAttach
                ? 'Attach one of your manifests to choose who can control this Assembly, or create a new one.'
                : 'The shell has not attached a manifest to this Assembly.'}
            </p>
            {data.onAttach && data.onCreate && (
              <div className="add-acts">
                <button
                  type="button"
                  className="gbtn"
                  disabled={locked}
                  onClick={data.onAttach}
                >
                  Attach manifest
                </button>
                <button
                  type="button"
                  className="gbtn plain"
                  disabled={locked}
                  onClick={data.onCreate}
                >
                  Create manifest
                </button>
              </div>
            )}
          </div>
        )}

        {data.step === 'pick' && (
          <div className="mf-pick">
            <p className="none-note">Choose one of your manifests to attach.</p>
            {data.error && (
              <p className="none-note" role="alert">
                Couldn't load all your manifests.{' '}
                <button
                  type="button"
                  className="gbtn plain"
                  onClick={data.error.retry}
                >
                  Retry
                </button>
              </p>
            )}
            {!data.options ? (
              <p className="none-note">Loading manifests…</p>
            ) : data.options.length === 0 ? (
              <p className="none-note">You have no manifests yet.</p>
            ) : (
              <ul className="mf-opts" aria-label="Your manifests">
                {data.options.map((option) => (
                  <li key={option.id}>
                    <button
                      type="button"
                      className="mf-opt"
                      disabled={locked}
                      onClick={option.onPick}
                    >
                      <span className="mn">
                        <b>{option.name}</b>
                        <i>
                          {[
                            countNote(option.controllers),
                            option.alsoOn && `also on ${option.alsoOn}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </i>
                      </span>
                      <span className="mf-go">Attach</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="add-acts">
              <button
                type="button"
                className="gbtn plain"
                onClick={data.onBack}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {data.step === 'create' && (
          <form
            className="add"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              data.onSubmit()
            }}
          >
            <label htmlFor="manifest-name">
              Name
              <input
                id="manifest-name"
                ref={input}
                value={data.name}
                placeholder="Kestrel crew"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!data.error}
                aria-describedby={
                  data.error ? 'manifest-name-error' : undefined
                }
                onChange={(event) => data.onName(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') data.onBack()
                }}
              />
            </label>
            <p className="none-note">
              The manifest is attached to this Assembly as soon as it is
              created. Add its controllers once it is attached.
            </p>
            {data.error && (
              <p className="err" id="manifest-name-error">
                {data.error}
              </p>
            )}
            <div className="add-acts">
              <button
                type="submit"
                className="gbtn"
                disabled={!data.canSubmit || locked}
              >
                Create and attach · 2 transactions
              </button>
              <button
                type="button"
                className="gbtn plain"
                onClick={data.onBack}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {children}
      </div>
    </div>
  )
}

/**
 * The attached manifest's name and controller count, above the controllers
 * list, with Detach for the shell. Detach asks first: the manifest is kept,
 * its controllers lose access to this Assembly.
 */
export const ManifestBar = ({
  name,
  count,
  assemblyName,
  locked,
  confirming,
  onAskDetach,
  onCancelDetach,
  onDetach,
}: {
  name: string
  count: number | null
  assemblyName: string
  locked: boolean
  confirming: boolean
  /** Absent for a controller: no Detach. */
  onAskDetach?: () => void
  onCancelDetach: () => void
  onDetach: () => void
}) => (
  <div className="mf">
    <div className="mf-bar">
      <span className="mf-name">
        <b>{name}</b>
        {count !== null && <i>{count}</i>}
      </span>
      {onAskDetach && !confirming && (
        <button
          type="button"
          className="rm"
          disabled={locked}
          onClick={onAskDetach}
        >
          Detach
        </button>
      )}
    </div>
    {confirming && (
      <div
        className="mf-confirm"
        role="alertdialog"
        aria-label="Detach manifest"
      >
        <p>
          Detach {name}?{' '}
          {count === null
            ? 'Its controllers lose'
            : `Its ${plural(count)} lose`}{' '}
          access to {assemblyName}. The manifest is kept and can be attached
          again.
        </p>
        <div className="add-acts">
          <button
            type="button"
            className="gbtn"
            disabled={locked}
            onClick={onDetach}
          >
            Detach
          </button>
          <button
            type="button"
            className="gbtn plain"
            disabled={locked}
            onClick={onCancelDetach}
          >
            Cancel
          </button>
        </div>
      </div>
    )}
  </div>
)
