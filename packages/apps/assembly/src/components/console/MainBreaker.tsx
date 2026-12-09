import type { EntityData } from '@evefrontier/dapp-kit'
import { MainBreakerView } from '@eveworld/ui-components'

import { isPanelEnabled, useFlagVariant } from '../../flags'
import { setGridPower } from '../../functions/setGridPower'
import type { PowerOnCheck } from './liveGrid'
import { powerOnNote, previewPowerOn } from './powerOn'
import { useSponsoredAction } from './useSponsoredAction'

/**
 * The main breaker: sends `set-power-grid` when a writer flips the lever.
 * Module breakers keep their settings either way, so switching back on
 * restores exactly what was on. Power on is held back when it would trip the
 * grid straight back off, and warns when nothing would get power.
 */
const MainBreaker = ({
  entity,
  on,
  writable,
  powerOn,
}: {
  entity: EntityData
  on: boolean
  writable: boolean
  /** While off: what Power on would meet */
  powerOn: PowerOnCheck | null
}) => {
  const { run, pending } = useSponsoredAction()
  // Only counts in builds that show the flag panel
  const preview = previewPowerOn(
    useFlagVariant('assembly-preview-power-on'),
    isPanelEnabled(),
  )
  const check = preview ?? powerOn

  const send = (next: boolean) => {
    // A previewed case is display only: the real grid may be on already
    if (preview) {
      console.info(
        'assembly-preview-power-on is set: Power on sends nothing while a case is previewed',
      )
      return
    }
    const word = next ? 'on' : 'off'
    run(
      {
        sending: `Switching the main breaker ${word}`,
        done: `Main breaker switched ${word}`,
        failed: `Couldn't switch the main breaker ${word}`,
      },
      (sendSponsoredTransaction) =>
        setGridPower({ entity, on: next, sendSponsoredTransaction }),
    )
  }

  return (
    <MainBreakerView
      on={preview ? false : on}
      writable={writable}
      locked={pending || entity.inFlight}
      onSwitch={send}
      powerOnNote={check && powerOnNote(check)}
    />
  )
}

export default MainBreaker
