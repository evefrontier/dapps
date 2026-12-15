/**
 * Game item/type information from the EVE Frontier Datahub API.
 *
 * Contains metadata about items, assemblies, and other game objects
 * including display names, descriptions, icons, and physical properties.
 *
 * @category Types
 */
export interface DatahubGameInfo {
  /** The type ID (matches on-chain type_id) */
  id: number
  /** Display name of the item/type */
  name: string
  /** Description text */
  description: string
  /** Mass in kg */
  mass: number
  /** Radius in meters */
  radius: number
  /** Volume in cubic meters */
  volume: number
  /** Portion size for stacking */
  portionSize: number
  /** Category group name (e.g., "Structures") */
  groupName: string
  /** Category group ID */
  groupId: number
  /** Top-level category name */
  categoryName: string
  /** Top-level category ID */
  categoryId: number
  /** URL to the item's icon image */
  iconUrl: string
}
