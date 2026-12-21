import { createContext, useContext } from 'react'
import type { To } from 'react-router-dom'

export interface BackNavigationDestination {
  to: To
  state?: unknown
  fromHistory: boolean
}

export interface NavigationHistoryValue {
  getBackDestination: (fallbackTo: To) => BackNavigationDestination
  goBack: (fallbackTo: To) => void
}

export const NavigationHistoryContext =
  createContext<NavigationHistoryValue | null>(null)

export function useNavigationHistory() {
  const context = useContext(NavigationHistoryContext)
  if (!context) {
    throw new Error(
      'useNavigationHistory must be used within NavigationHistoryProvider.',
    )
  }
  return context
}
