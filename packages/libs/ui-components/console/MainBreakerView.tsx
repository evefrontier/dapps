import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'

import HoldButton from './HoldButton'
import { CloseIcon } from './primitives'

/**
 * The main breaker's switch, for writers; read-only viewers get nothing (the
 * sidebar already says whether the grid is on). While on, Power off opens a
 * blue confirmation that cuts power only after a hold, since it takes every
 * module offline. While off, Power on is a single click with an optional note
 * under it; a blocking note (it would trip the grid straight back off)
 * disables it.
 */
const MainBreakerView = ({
  on,
  writable,
  locked,
  onSwitch,
  powerOnNote = null,
}: {
  on: boolean
  writable: boolean
  /** True while a transaction is being sent or is in flight. */
  locked: boolean
  onSwitch: (next: boolean) => void
  /** While off: a note under Power on; `blocks` disables it. */
  powerOnNote?: { text: string; blocks: boolean } | null
}) => {
  const [confirming, setConfirming] = useState(false)
  const whyId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const powerOn = useRef<HTMLButtonElement>(null)
  const keepOn = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDivElement>(null)
  // The state the switch was asked for, until it shows; null when there is no
  // focus to look after. Sending unmounts the dialog (or, once the grid
  // flips, the button pressed), so focus has to be put back on the switch
  const expected = useRef<boolean | null>(null)

  const send = (next: boolean) => {
    setConfirming(false)
    expected.current = next
    onSwitch(next)
  }

  // Once the action settles, focus goes to whichever switch is showing (the
  // old one is disabled while it runs, so it can't take focus any sooner).
  // A refetch can still show the old state for a moment, so this keeps
  // watching until the asked-for state shows, then moves focus to the new
  // switch. It only moves focus that was lost or left on the switch: never
  // away from something the viewer has moved on to
  useEffect(() => {
    if (expected.current === null || locked) return
    const active = document.activeElement
    const onSwitchOrLost =
      !active ||
      active === document.body ||
      active === trigger.current ||
      active === powerOn.current
    if (!onSwitchOrLost) {
      expected.current = null
      return
    }
    ;(on ? trigger : powerOn).current?.focus()
    if (on === expected.current) expected.current = null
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

  // Dismissing puts focus back on the button that opened the confirmation.
  // The button is hidden while the confirmation shows, so focus waits for the
  // render that shows it again
  const restoreFocus = useRef(false)
  const dismiss = () => {
    restoreFocus.current = true
    setConfirming(false)
  }

  // Opening it moves focus in, so Escape works at once and screen readers
  // announce the dialog
  useEffect(() => {
    if (confirming) {
      keepOn.current?.focus()
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      trigger.current?.focus()
    }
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
        <>
          <button
            ref={powerOn}
            type="button"
            className="pbtn hot"
            disabled={locked || powerOnNote?.blocks === true}
            aria-describedby={powerOnNote ? whyId : undefined}
            onClick={() => send(true)}
          >
            Power on
          </button>
          {powerOnNote && (
            <p
              id={whyId}
              className={`pbtn-why${powerOnNote.blocks ? ' blocks' : ''}`}
            >
              {powerOnNote.text}
            </p>
          )}
        </>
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
