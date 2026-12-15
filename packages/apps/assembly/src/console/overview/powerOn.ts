import type { PowerOnCheck } from '@evefrontier/dapp-kit'

/** Sample `PowerOnCheck`s for each `assembly-preview-power-on` case. */
const PREVIEW_CASES: Record<string, PowerOnCheck> = {
  trip: { trips: true, noOutput: false },
  'no-generator': { trips: false, noOutput: true },
  fits: { trips: false, noOutput: false },
}

/**
 * The sample case to show instead of the grid's own, when the flag panel is
 * enabled and the `assembly-preview-power-on` variant names one; else null.
 */
export const previewPowerOn = (
  variant: string,
  panelEnabled: boolean,
): PowerOnCheck | null => (panelEnabled && PREVIEW_CASES[variant]) || null

/**
 * What to say under Power on: why it is held back (it would trip), or a
 * warning that the generators make nothing; null when it would just work.
 */
export const powerOnNote = ({
  trips,
  noOutput,
}: PowerOnCheck): { text: string; blocks: boolean } | null => {
  if (trips) {
    return {
      text: 'More power output needed to power on assembly',
      blocks: true,
    }
  }
  if (noOutput) {
    return {
      text: 'No generator output, modules will stay unpowered',
      blocks: false,
    }
  }
  return null
}
