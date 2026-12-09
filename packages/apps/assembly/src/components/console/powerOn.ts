import type { PowerOnCheck } from './liveGrid'

/** MW at 10^4, as the console shows them */
const MW = 10_000n

/** Sample `PowerOnCheck`s for each `assembly-preview-power-on` case. */
const PREVIEW_CASES: Record<string, PowerOnCheck> = {
  trip: { needMw: 30n * MW, outputMw: 10n * MW },
  'no-generator': { needMw: 0n, outputMw: 0n },
  fits: { needMw: 20n * MW, outputMw: 50n * MW },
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
  needMw,
  outputMw,
}: PowerOnCheck): { text: string; blocks: boolean } | null => {
  if (needMw > outputMw) {
    return {
      text: 'More power output needed to power on assembly',
      blocks: true,
    }
  }
  if (outputMw === 0n) {
    return {
      text: 'No generator output, modules will stay unpowered',
      blocks: false,
    }
  }
  return null
}
