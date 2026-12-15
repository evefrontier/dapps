import { DEFAULT_GRAPHQL_NETWORK, getTxUrl } from '@evefrontier/dapp-kit'
import { ToastView } from '@eveworld/ui-components'
import { useToast } from './ToastContext'
import { toastData } from './toastModel'

/**
 * The console's transaction toast: the current toast, drawn by ToastView. A
 * transaction links to Suiscan on the network dapp-kit reads from.
 */
const Toast = () => {
  const { toast, dismiss } = useToast()
  return (
    <ToastView
      toast={
        toast
          ? {
              ...toastData(toast, (digest) =>
                getTxUrl(`sui:${DEFAULT_GRAPHQL_NETWORK}`, digest),
              ),
              id: toast.id,
            }
          : null
      }
      onDismiss={dismiss}
    />
  )
}

export default Toast
