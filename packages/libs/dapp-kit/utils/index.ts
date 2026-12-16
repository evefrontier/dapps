export {
  WORLD_TYPE_KEYS,
  type WorldTypeKey,
} from '@evefrontier/wallet-core/tenant'
// Power grid as the chain projects it now (`power_grid::projected_snapshot`)
export type {
  GeneratorSnapshot,
  ModuleSnapshot,
  PowerStatus,
  ProjectedBay,
  ProjectedPool,
  ProjectedSnapshot,
} from '@evefrontier/world-sdk'
// Roles on an entity: shell, controller, visitor
export {
  canManage,
  type EntityRole,
  type EntityRoleInput,
  findCharacterByWallet,
  findCharactersByWallet,
  findLatestCharacterByWallet,
  getEntityRole,
  isController,
  isFullAddress,
  type NewControllerResult,
  needsWalletCharacters,
  resolveNewController,
  resolveWalletRole,
  sameAddress,
  type WalletCharactersNeedInput,
  type WalletRoleInput,
  withoutReplacedCharacters,
} from '../access/role'
// Characters: the directory from world events, and search over it
export {
  fetchCharacterDirectory,
  fetchCharactersById,
  fetchWalletCharacters,
  resolveIndexedCharacters,
  searchCharacters,
  searchIndexedCharacters,
} from '../characters/characters'
// Constants
export * from '../config/constants'
export type { ErrorType } from '../core/errors'
// Error handling
export { ERROR_MESSAGES, ERRORS, parseErrorFromMessage } from '../core/errors'
// General utilities
export * from '../core/format'
// Logging
export {
  createLogger,
  logger,
  type ResolveLogLevelFromEnvOptions,
  resolveLogLevelFromEnv,
} from '../core/logger'
// Datahub utilities
export { getDatahubGameInfo, typeNamesFrom } from '../datahub/datahub'
// World entity utilities
export {
  fetchEntity,
  fetchEntityOwner,
  fetchManifest,
  fetchManifestsListing,
  fetchOwnedManifests,
  isEntity,
  parseEntity,
  type RawEntity,
} from '../entity/entity'
export {
  getObjectId,
  getRegistryAddress,
  parseStatus,
} from '../entity/mapping'
// Power grid: fuel burn (port of power::fuel_math) and display state
export {
  type BurnBreakdown,
  burnBreakdown,
  FUEL_SCALE,
  fromFixed,
  fuelBurn,
  fuelBurnPerHour,
  fuelFactor,
  fuelScale,
  fuelUnit,
  type GeneratorBurnInput,
  type GridProjection,
  generatorBurn,
  generatorOutput,
  msUntilEmpty,
  normalizeFuel,
  normalizeMw,
  POOLS_FUEL_SCALE,
  poolGeneratorBurn,
  powerScale,
  projectedFuel,
  projectGrid,
  sharedBurnImpulse,
  usedMw,
  volatilityShare,
} from '../grid/fuel'
export {
  type GeneratorState,
  type GeneratorStatus,
  type GridStatus,
  type GridSummary,
  generatorStates,
  gridSummary,
  type ModuleState,
  type ModuleStatus,
  moduleStates,
  type NoPowerReason,
} from '../grid/grid'
export {
  fetchProjectedSnapshot,
  parseProjectedSnapshot,
} from '../grid/gridSnapshot'
// Power grid now: the chain's projection when read, else the local one
export {
  type LiveGenerator,
  type LiveGrid,
  liveGrid,
  type PowerOnCheck,
  snapshotExpiresAt,
  type TimedSnapshot,
} from '../grid/liveGrid'
export {
  type AutoConnectState,
  shouldAutoConnect,
  type WalletConnectionStatus,
} from '../wallet/autoConnect'
// Wallet picked by handleConnect: the client wallet or EVE Vault only
export { pickConnectWallet } from '../wallet/connectWallet'
