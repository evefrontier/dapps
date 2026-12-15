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

const LOG_LEVELS: LogLevel[] = ['silent', 'error', 'warn', 'info', 'debug']
const LOGGER_SOURCE_HINTS = ['logger.ts', 'logger.js', 'logger.mjs']

const isLogLevel = (value?: string | null): value is LogLevel => {
  if (!value) {
    return false
  }

  return LOG_LEVELS.includes(value.toLowerCase() as LogLevel)
}

const getProcessObject = (): GlobalProcess | undefined => {
  try {
    return (globalThis as GlobalWithProcess).process
  } catch {
    return undefined
  }
}

/** Inputs for {@link resolveLogLevelFromEnv} (mirrors Vite `import.meta.env`). @category Logging */
export type ResolveLogLevelFromEnvOptions = {
  /** `import.meta.env.VITE_LOG_LEVEL` — when set to a valid level, overrides mode. */
  viteLogLevel?: string | undefined
  /** `import.meta.env.MODE` — `production` → `error`, `test` → `warn`, else `debug`. */
  viteMode?: string | undefined
}

/**
 * Resolves log level from `VITE_LOG_LEVEL` (if a valid level) and Vite `MODE`.
 * Exported for unit tests; {@link createLogger} uses the snapshot at module load.
 * @category Logging
 */
export function resolveLogLevelFromEnv(
  options: ResolveLogLevelFromEnvOptions,
): LogLevel {
  const { viteLogLevel, viteMode } = options

  if (isLogLevel(viteLogLevel)) {
    return viteLogLevel.toLowerCase() as LogLevel
  }

  if (viteMode === 'production') {
    return 'error'
  }

  if (viteMode === 'test') {
    return 'warn'
  }

  return 'debug'
}

const resolveEnvLogLevel = (): LogLevel => {
  return resolveLogLevelFromEnv({
    viteLogLevel: import.meta.env.VITE_LOG_LEVEL as string | undefined,
    viteMode: import.meta.env.MODE as string | undefined,
  })
}

const normalizeSeparators = (path: string): string => {
  return path.replace(/\\/g, '/')
}

const stripOrigin = (path: string): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return path.replace(window.location.origin, '')
  }

  return path
}

const stripWorkspaceRoot = (path: string): string => {
  try {
    const globalProcess = getProcessObject()
    if (globalProcess && typeof globalProcess.cwd === 'function') {
      const cwd = normalizeSeparators(globalProcess.cwd())
      if (path.startsWith(cwd)) {
        return path.slice(cwd.length)
      }
    }
  } catch {
    // Ignore if process is unavailable
  }
  return path
}

const sanitizeFilePath = (path: string): string => {
  if (!path) {
    return ''
  }

  let cleaned = normalizeSeparators(path)
  cleaned = cleaned.replace(
    /^webpack-internal:\/\/\/|^vite:\/\/|^file:\/\//,
    '',
  )
  cleaned = stripOrigin(cleaned)
  cleaned = stripWorkspaceRoot(cleaned)
  cleaned = cleaned.split(/[?#]/)[0] ?? ''
  return cleaned
}

const parseStackLine = (line: string): StackFrame | undefined => {
  const match = line.match(/(?:\()?(.*?):(\d+):(\d+)\)?$/)
  if (!match) {
    return undefined
  }

  const [, rawPath, lineNumber, columnNumber] = match
  if (!rawPath || !lineNumber || !columnNumber) {
    return undefined
  }

  return {
    filePath: rawPath,
    lineNumber: Number(lineNumber),
    columnNumber: Number(columnNumber),
  }
}

const captureStack = (): string | undefined => {
  try {
    return new Error().stack
  } catch {
    return undefined
  }
}

const getCallerFrameFromStack = (stack?: string): StackFrame | undefined => {
  if (!stack) {
    return undefined
  }

  const lines = stack.split('\n').slice(1)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (
      !line ||
      LOGGER_SOURCE_HINTS.some((hint) => line.includes(hint)) ||
      line.includes('node:internal')
    ) {
      continue
    }

    const frame = parseStackLine(line)
    if (frame) {
      return frame
    }
  }

  return undefined
}

const deriveScopeFromPath = (filePath?: string): string | undefined => {
  if (!filePath) {
    return undefined
  }

  const cleaned = sanitizeFilePath(filePath)
  const segments = cleaned.split('/').filter(Boolean)

  if (segments.length === 0) {
    return undefined
  }

  const fileName = segments.pop()
  if (!fileName) {
    return undefined
  }
  const parent = segments.pop()
  const baseName = fileName.replace(/\.[^.]+$/, '')

  return parent ? `${parent}/${baseName}` : baseName
}

const getLocationLabel = (frame?: StackFrame): string | undefined => {
  if (!frame?.filePath) {
    return undefined
  }

  const cleaned = sanitizeFilePath(frame.filePath)
  const parts = cleaned.split('/').filter(Boolean)
  const shortPath =
    parts.length > 2 ? parts.slice(-2).join('/') : parts.join('/') || cleaned

  if (!shortPath) {
    return undefined
  }

  if (frame.lineNumber) {
    return `${shortPath}:${frame.lineNumber}`
  }

  return shortPath
}

const resolveLoggerScope = (providedScope?: string): string | undefined => {
  if (providedScope) {
    return providedScope
  }

  const frame = getCallerFrameFromStack(captureStack())
  return deriveScopeFromPath(frame?.filePath)
}

const ENV_LOG_LEVEL = resolveEnvLogLevel()

const shouldLog = (
  requestedLevel: LogLevel,
  activeLevel: LogLevel,
): boolean => {
  return LOG_LEVELS.indexOf(requestedLevel) <= LOG_LEVELS.indexOf(activeLevel)
}

/**
 * Builds the "[scope] (file:line)" prefix for a log call. The scope is left
 * out when it matches what the call site's path already shows.
 */
const buildLogPrefix = (
  frame: StackFrame | undefined,
  resolvedScope: string | undefined,
): string => {
  const locationScopeCandidate = deriveScopeFromPath(frame?.filePath)
  const showScope =
    resolvedScope &&
    (!locationScopeCandidate || locationScopeCandidate !== resolvedScope)
  const locationLabel = getLocationLabel(frame)

  const prefixParts: string[] = []
  if (showScope) {
    prefixParts.push(`[${resolvedScope}]`)
  }
  if (locationLabel) {
    prefixParts.push(`(${locationLabel})`)
  }
  return prefixParts.join(' ')
}

const prependLogPrefix = (prefix: string, args: unknown[]): unknown[] => {
  if (!prefix) {
    return args
  }
  if (args.length === 0) {
    return [prefix]
  }
  // Merge prefix into the first argument when it's a string so the first
  // arg remains the console format string (e.g. "%s …" still works).
  if (typeof args[0] === 'string') {
    return [`${prefix} ${args[0]}`, ...args.slice(1)]
  }
  return [prefix, ...args]
}

/**
 * Create a logger scoped to the current module. If no scope is provided, the
 * logger automatically derives the filename (plus parent folder) from the call
 * site so logs stay consistent without manual strings.
 * @category Logging
 */
export const createLogger = ({
  scope,
  level = ENV_LOG_LEVEL,
}: CreateLoggerOptions = {}): Logger => {
  const resolvedScope = resolveLoggerScope(scope)

  const log =
    (consoleMethod: keyof Console, logLevel: LogLevel): LoggerFn =>
    (...args: unknown[]) => {
      if (!shouldLog(logLevel, level)) {
        return
      }

      const method = (console?.[consoleMethod] ?? console.log) as (
        ...args: unknown[]
      ) => void
      if (!method) {
        return
      }

      const frame = getCallerFrameFromStack(captureStack())
      const prefix = buildLogPrefix(frame, resolvedScope)
      method.apply(console, prependLogPrefix(prefix, args))
    }

  return {
    debug: log('debug', 'debug'),
    info: log('info', 'info'),
    warn: log('warn', 'warn'),
    error: log('error', 'error'),
    child: (childScope: string) => {
      const nestedScope =
        resolvedScope && resolvedScope.length > 0
          ? `${resolvedScope}:${childScope}`
          : childScope
      return createLogger({ scope: nestedScope, level })
    },
  }
}

/**
 * Default logger instance scoped to the application root. Prefer using
 * module-level loggers (via `createLogger()`) for better call-site context.
 * @category Logging
 */
export const logger = createLogger()
