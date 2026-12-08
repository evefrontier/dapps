import { type ReactNode, useEffect, useRef } from 'react'

import HoldButton from './HoldButton'

/** One of the shell's manifests, in the Attach list. */
export interface ManifestOption {
  id: string
  name: string
  /** Null when not known. */
  controllers: number | null
  /** Another Assembly it is already attached to. */
  alsoOn?: string
  /** The shell is only listed on it: it can attach it but not edit it. */
  listedOnly?: boolean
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

/** `0x3fa1…c2d9`: enough to tell manifests of the same name apart. */
const shortId = (id: string) =>
  id.length > 14 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id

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
        {data.step === 'empty' && (
          <div className="mf-empty">
            <span className="mf-icon" aria-hidden="true" />
            <div className="mf-text">
              <p className="mf-title">No manifest attached</p>
              <p className="none-note">
                {data.onAttach
                  ? 'Attach a manifest or create a new one to choose who can control this assembly.'
                  : 'The shell has not attached a manifest to this assembly.'}
              </p>
            </div>
            {data.onAttach && data.onCreate && (
              <div className="add-acts">
                <button
                  type="button"
                  className="gbtn"
                  disabled={locked}
                  onClick={data.onAttach}
                >
                  Attach
                </button>
                <button
                  type="button"
                  className="gbtn plain"
                  disabled={locked}
                  onClick={data.onCreate}
                >
                  Create new
                </button>
              </div>
            )}
          </div>
        )}

        {data.step === 'pick' && (
          <div className="mf-pick">
            <h3 className="ov-h">Attach manifest</h3>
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
                            option.listedOnly && 'listed · read-only',
                            shortId(option.id),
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
            <h3 className="ov-h">Create manifest</h3>
            <p className="none-note">
              The manifest will be attached to this assembly and you will be
              able to add controllers. This takes two transactions.
            </p>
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
                Create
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

        {children && <h3 className="ov-h">Controllers</h3>}
        {children}
      </div>
    </div>
  )
}

/**
 * The attached manifest's name, above the controllers list, with Detach for
 * the shell. Detach asks first: the manifest is kept, the controllers it
 * gave access lose it.
 */
export const ManifestBar = ({
  name,
  assemblyName,
  locked,
  confirming,
  note,
  onAskDetach,
  onCancelDetach,
  onDetach,
}: {
  name: string
  assemblyName: string
  locked: boolean
  confirming: boolean
  /** A line under the bar, e.g. that only the manifest's author edits it. */
  note?: string
  /** Absent for a controller: no Detach. */
  onAskDetach?: () => void
  onCancelDetach: () => void
  onDetach: () => void
}) => {
  const trigger = useRef<HTMLButtonElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const wasConfirming = useRef(false)

  // Opening the confirm moves focus into it, so Escape works at once and
  // screen readers announce it; dismissing puts focus back on Detach
  useEffect(() => {
    if (confirming) cancel.current?.focus()
    else if (wasConfirming.current) trigger.current?.focus()
    wasConfirming.current = confirming
  }, [confirming])

  return (
    <div className="mf">
      <div className="mf-bar">
        <span className="mf-name">
          <small>Manifest</small>
          <b>{name}</b>
        </span>
        {onAskDetach && !confirming && (
          <button
            ref={trigger}
            type="button"
            className="rm"
            disabled={locked}
            onClick={onAskDetach}
          >
            Detach
          </button>
        )}
      </div>
      {note && !confirming && <p className="none-note">{note}</p>}
      {confirming && (
        <div
          className="mf-confirm"
          role="alertdialog"
          aria-label="Detach manifest"
          // Escape backs out of the confirm, like the ×
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !locked) onCancelDetach()
          }}
        >
          <button
            ref={cancel}
            type="button"
            className="mf-x"
            aria-label="Cancel"
            disabled={locked}
            onClick={onCancelDetach}
          >
            ×
          </button>
          <span className="mf-icon" aria-hidden="true" />
          <div className="mf-text">
            <p className="mf-title">Detach manifest</p>
            <p>
              Controllers added through this manifest will lose access to{' '}
              {assemblyName}. The manifest will be kept and can be attached
              again.
            </p>
            <HoldButton
              label="Detach"
              sub="Press and hold to continue"
              disabled={locked}
              onComplete={onDetach}
            />
          </div>
        </div>
      )}
    </div>
  )
}
