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

/** A success notification for {@link NotificationContextType.notify}. @category Types */
export interface NotifySuccess {
  type: Severity.Success
  /** Digest of the transaction that succeeded */
  txHash?: string
  message?: string
  /** Called when the notification is closed */
  onSuccess?: () => void
}

/** An error, warning or info notification for {@link NotificationContextType.notify}. @category Types */
export interface NotifyOther {
  type: Severity.Error | Severity.Warning | Severity.Info
  message?: string
}

/** @category Types */
export interface NotificationContextType {
  notify: (notification: NotifySuccess | NotifyOther) => void
  notification: NotificationState
  handleClose: () => void
}

/** @category Types */
export interface NotificationState {
  message: string
  txHash: string
  onSuccess: () => void
  severity: Severity
  handleClose: () => void
  isOpen: boolean
}
