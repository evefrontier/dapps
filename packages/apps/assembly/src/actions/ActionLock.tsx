import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'

interface ActionLockValue {
  /** True while any console action is being sent or refetched */
  pending: boolean
  /** Takes the console's write lock; false when another write holds it */
  lock: () => boolean
  unlock: () => void
}

const ActionLockContext = createContext<ActionLockValue>({
  pending: false,
  lock: () => true,
  unlock: () => {},
})

/**
 * Holds the lock the console's writes share: a write locks the whole console
 * while it is in flight. The lock is a ref, so two writes started in the same
 * tick can't both take it; `pending` mirrors it for rendering.
 */
export const ActionLockProvider = ({ children }: { children: ReactNode }) => {
  const [pending, setPending] = useState(false)
  const locked = useRef(false)

  const lock = useCallback(() => {
    if (locked.current) return false
    locked.current = true
    setPending(true)
    return true
  }, [])
  const unlock = useCallback(() => {
    locked.current = false
    setPending(false)
  }, [])

  const value = useMemo(
    () => ({ pending, lock, unlock }),
    [pending, lock, unlock],
  )
  return (
    <ActionLockContext.Provider value={value}>
      {children}
    </ActionLockContext.Provider>
  )
}

/** The shared write lock: `lock` / `unlock`, and `pending` while it is held. */
export const useActionLock = () => useContext(ActionLockContext)
