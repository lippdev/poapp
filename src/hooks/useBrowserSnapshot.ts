import { useSyncExternalStore } from 'react'

const noSubscription = () => () => {}

export function useBrowserSnapshot<T>(read: () => T, fallback: T): T {
  return useSyncExternalStore(noSubscription, read, () => fallback)
}
