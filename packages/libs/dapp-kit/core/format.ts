import type { SuiChain } from '@mysten/wallet-standard'

/**
 * Abbreviate a Sui address or hex string for display.
 *
 * Shortens long addresses to show only the beginning and end characters
 * with ellipsis in the middle.
 *
 * @category Utilities - Formatting
 * @param string - The address or hex string to abbreviate
 * @param precision - Number of characters to show on each end (default: 5)
 * @param expanded - If true, returns the full string without abbreviation
 * @returns The abbreviated string (e.g., "0x123...abc")
 *
 * @example
 * ```typescript
 * abbreviateAddress("0x1234567890abcdef1234567890abcdef"); // "0x123...bcdef"
 * abbreviateAddress("0x1234567890abcdef", 3);              // "0x1...def"
 * abbreviateAddress("0x1234567890abcdef", 5, true);        // Full address
 * ```
 */
export const abbreviateAddress = (
  string?: `0x${string}` | string,
  precision = 5,
  expanded = false,
): string => {
  if (!string) return ''
  if (expanded) return string
  if (string.length <= precision * 2) return string
  return `${string.slice(0, precision)}...${string.slice(-precision)}`
}

/**
 * Generate a Suiscan transaction URL for a given transaction hash.
 *
 * @category Utilities - Assembly
 * @param suiChain - The Sui chain identifier (e.g., "sui:testnet", "sui:mainnet")
 * @param txHash - The transaction digest hash
 * @returns Full Suiscan URL to view the transaction
 *
 * @example
 * ```typescript
 * const url = getTxUrl("sui:testnet", "ABC123...");
 * // Returns: "https://suiscan.xyz/testnet/tx/ABC123..."
 * ```
 */
export const getTxUrl = (suiChain: SuiChain, txHash: string): string => {
  const network = suiChain.split(':')[1] ?? suiChain

  return `https://suiscan.xyz/${network}/tx/${txHash}`
}

/** Strips protocol (e.g. https://) from a URL and returns the rest. @category Utilities - Formatting */
export const parseURL = (string: string): string => {
  if (string.includes('://')) {
    return string.split('://')[1] ?? string
  }
  return string
}

/** Copies the given string to the clipboard. @category Utilities - Formatting */
export const clickToCopy = (string: string) => {
  return navigator.clipboard.writeText(string)
}

/** Removes trailing zeros after the last significant decimal. @category Utilities - Formatting */
export const removeTrailingZeros = (number: string) => {
  return number.replace(/(\.\d*?[1-9])0+$|\.0*$/, '$1')
}

/**
 * Volume of an inventory stack in nano-m³ (10^-9 m³), as world v1 counts it
 * toward an inventory's `used`: `ceil(unitVolume × quantity / 10^decimals)`.
 *
 * @category Utilities - Formatting
 * @param quantity - Stack quantity in base units (items, or 10^-9 kg for mass)
 * @param unitVolume - nano-m³ per item, or per kg for mass
 * @param decimals - Decimals of `quantity`: 0 for items, 9 for mass
 * @returns Volume in nano-m³
 */
export const getStackVolume = (
  quantity: bigint,
  unitVolume: bigint,
  decimals: number,
): bigint => {
  const scale = 10n ** BigInt(decimals)
  return (quantity * unitVolume + scale - 1n) / scale
}

/**
 * Volume of an inventory stack in m³; see {@link getStackVolume}.
 *
 * @category Utilities - Formatting
 * @param quantity - Stack quantity in base units (items, or 10^-9 kg for mass)
 * @param unitVolume - nano-m³ per item, or per kg for mass
 * @param decimals - Decimals of `quantity`: 0 (default) for items, 9 for mass
 * @returns Volume in m³
 */
export const getVolumeM3 = (
  quantity: bigint,
  unitVolume: bigint,
  decimals = 0,
): number => formatM3(getStackVolume(quantity, unitVolume, decimals))

/**
 * Converts a world volume from nano-m³ (10^-9 m³), the unit of inventory
 * `capacity`, `used` and item volumes, to m³.
 *
 * @category Utilities - Formatting
 * @param quantity - Volume in nano-m³
 * @returns Volume in m³
 *
 * @example
 * ```typescript
 * const m3 = formatM3("260100000000"); // 260.1
 * ```
 */
export const formatM3 = (quantity: string | bigint): number => {
  return Number(quantity) / 1e9
}

/**
 * Format a duration in seconds to a human-readable string.
 *
 * Displays the duration in days, hours, minutes, and seconds as appropriate.
 *
 * @category Utilities - Formatting
 * @param seconds - Duration in seconds
 * @returns Formatted duration string (e.g., "02d 05h 30m 15s")
 *
 * @example
 * ```typescript
 * formatDuration(3665);   // "01h 01m 05s"
 * formatDuration(90061);  // "01d 01h 01m 01s"
 * formatDuration(45);     // "45s"
 * ```
 */
export const formatDuration = (seconds: number): string => {
  if (seconds === 0) return '0m 0s'

  const days = Math.floor(seconds / (24 * 3600))
  seconds %= 24 * 3600
  const hours = Math.floor(seconds / 3600)
  seconds %= 3600
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = seconds % 60

  const formattedDays = String(days).padStart(2, '0')
  const formattedHours = String(hours).padStart(2, '0')
  const formattedMinutes = String(minutes).padStart(2, '0')
  const formattedSeconds = String(remainingSeconds.toFixed(0)).padStart(2, '0')

  if (days > 0) {
    return `${formattedDays}d ${formattedHours}h ${formattedMinutes}m ${formattedSeconds}s`
  } else if (hours > 0) {
    return `${formattedHours}h ${formattedMinutes}m ${formattedSeconds}s`
  } else if (minutes > 0) {
    return `${formattedMinutes}m ${formattedSeconds}s`
  } else {
    return `${formattedSeconds}s`
  }
}
