import { type KeyboardEvent, useEffect, useRef, useState } from 'react'

import HoldButton from './HoldButton'
import { CloseIcon } from './primitives'

/**
 * The main breaker's switch, for writers; read-only viewers get nothing (the
 * sidebar already says whether the grid is on). While on, Power off opens a
 * blue confirmation that cuts power only after a hold, since it takes every
 * module offline. While off, Power on is a single click.
 */
const MainBreakerView = ({
  on,
  writable,
  locked,
  onSwitch,
}: {
  on: boolean
  writable: boolean
  /** True while a transaction is being sent or is in flight. */
  locked: boolean
  onSwitch: (next: boolean) => void
}) => {
  const [confirming, setConfirming] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const powerOn = useRef<HTMLButtonElement>(null)
  const keepOn = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  // Set when the hold completes: the dialog is gone, so focus has to land on
  // the switch once the action settles
  const refocus = useRef(false)

  const send = (next: boolean) => {
    setConfirming(false)
    refocus.current = true
    onSwitch(next)
  }

  // After the hold completes, focus goes to whichever switch is showing once
  // the action settles: Power on when the grid went off, Power off if it did
  // not (the old button is disabled while the action runs, so it can't take
  // focus any sooner)
  useEffect(() => {
    if (locked || !refocus.current) return
    refocus.current = false
    ;(on ? trigger : powerOn).current?.focus()
  }, [on, locked])

  // Keep Tab inside the dialog while it is open
  const trapTab = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return
    const buttons = dialog.current?.querySelectorAll<HTMLButtonElement>(
      'button:not(:disabled)',
    )
    const first = buttons?.[0]
    const last = buttons?.[buttons.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // Dismissing puts focus back on the button that opened the confirmation
  const dismiss = () => {
    setConfirming(false)
    trigger.current?.focus()
  }

  // Opening it moves focus in, so Escape works at once and screen readers
  // announce the dialog
  useEffect(() => {
    if (confirming) keepOn.current?.focus()
  }, [confirming])

  // A refetch can show it already off with the hold open: drop the hold
  useEffect(() => {
    if (!on) setConfirming(false)
  }, [on])

  if (!writable) return null

  return (
    <>
      {on ? (
        <button
          ref={trigger}
          type="button"
          className="pbtn"
          disabled={locked}
          onClick={() => setConfirming(true)}
        >
          Power off
        </button>
      ) : (
        <button
          ref={powerOn}
          type="button"
          className="pbtn hot"
          disabled={locked}
          onClick={() => send(true)}
        >
          Power on
        </button>
      )}
      {confirming && on && (
        <div
          ref={dialog}
          className="pmodal"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="pm-title"
          aria-describedby="pm-body"
          onKeyDown={(event) => {
            if (event.key === 'Escape') dismiss()
            else trapTab(event)
          }}
        >
          <button
            ref={keepOn}
            type="button"
            className="pm-x"
            aria-label="Keep it on"
            onClick={dismiss}
          >
            <CloseIcon />
          </button>
          <div className="pm-r">
            <svg className="pm-ic" viewBox="0 0 32 32" aria-hidden="true">
              <path
                d="M16 2 30 16 16 30 2 16Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M11 11l10 10M21 11 11 21"
                stroke="currentColor"
                strokeWidth="1.4"
              />
            </svg>
            <div>
              <b id="pm-title">Power off</b>
              <p id="pm-body">
                All modules will go offline at once. Each breaker keeps its
                setting.
              </p>
            </div>
          </div>
          <HoldButton
            label="Power off"
            sub="Press and hold to continue"
            disabled={locked}
            onComplete={() => send(false)}
          />
        </div>
      )}
    </>
  )
}

export default MainBreakerView
