import type { SUI_GRAPHQL_NETWORKS } from '../utils'

// =========================================
// Query Parameters
// =========================================

/** @category Types */
export enum QueryParams {
  ITEM_ID = 'itemId',
  TENANT = 'tenant',
}

/** @category Types */
export type SuiGraphqlNetwork = (typeof SUI_GRAPHQL_NETWORKS)[number]

// =========================================
// Assembly State and Actions
// =========================================

/** @category Types */
export enum State {
  NULL = 'NULL',
  UNANCHORED = 'UNANCHORED',
  ANCHORED = 'anchored', // Anchored + offline
  ONLINE = 'online', // Anchored + online
  DESTROYED = 'destroyed',
}

// =========================================
// UI Related Types
// =========================================

/** @category Types */
export enum Severity {
  Error = 'error',
  Warning = 'warning',
  Info = 'info',
  Success = 'success',
}

/** @category Types */
export interface Notify {
  type: Severity
  message: string
  name?: string
  namespace?: string
  namespaceLabel?: string
}

// =========================================
// Datahub Game Info
// =========================================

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

// =========================================
// Logger Types
// =========================================

/** Log levels, from quietest to loudest. @category Logging */
export type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug'

/** @internal */
export type GlobalProcess = {
  env?: Record<string, string | undefined>
  cwd?: () => string
}

/** @internal */
export type GlobalWithProcess = typeof globalThis & {
  process?: GlobalProcess
}

/** @internal */
export interface StackFrame {
  filePath: string
  lineNumber?: number
  columnNumber?: number
}

/** A logger method; takes the same arguments as `console.log`. @category Logging */
export type LoggerFn = (...args: unknown[]) => void

/** A scoped logger that drops messages below its level. @category Logging */
export interface Logger {
  debug: LoggerFn
  info: LoggerFn
  warn: LoggerFn
  error: LoggerFn
  /**
   * Create a scoped logger that inherits the current options.
   */
  child: (scope: string) => Logger
}

/** Options for {@link createLogger}. @category Logging */
export interface CreateLoggerOptions {
  /** Label printed with each message; derived from the call site when omitted */
  scope?: string
  /** Lowest level to print; defaults to the level from {@link resolveLogLevelFromEnv} */
  level?: LogLevel
}
