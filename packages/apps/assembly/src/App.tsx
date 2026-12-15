import { createLogger, useSmartObject } from '@evefrontier/dapp-kit'
import { useEffect } from 'react'
import { ActionLockProvider } from './actions/ActionLock'
import Toast from './actions/toast/Toast'
import { ToastProvider } from './actions/toast/ToastContext'
import Console from './console/Console'

const log = createLogger()

/**
 * The app: the grid console, its only screen, and its transaction toast.
 * There is no routing; the path is ignored. The console has its own top bar
 * and connect button, and is read-only for visitors, so no wallet is needed
 * to open it.
 */
const App = () => {
  const { entity } = useSmartObject()

  useEffect(() => {
    if (entity?.id) log.info('[Dapp] Assembly %s selected', entity.id)
  }, [entity?.id])

  return (
    <ToastProvider>
      <ActionLockProvider>
        <Console />
        <Toast />
      </ActionLockProvider>
    </ToastProvider>
  )
}

export default App
