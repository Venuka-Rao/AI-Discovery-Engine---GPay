'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import {
  PREFERENCES,
  applyTheme,
  getStoredPreference,
  getSystemTheme,
  resolveTheme,
  storePreference,
} from '../lib/theme.js'

const ThemeContext = createContext({
  preference: 'system',
  resolved: 'light',
  setPreference: () => {},
})

export function useTheme() {
  return useContext(ThemeContext)
}

export default function ThemeProvider({ children }) {
  const [preference, setPrefState] = useState('system')
  const [system, setSystem] = useState('light')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setPrefState(getStoredPreference())
    setSystem(getSystemTheme())
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystem(mq.matches ? 'dark' : 'light')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [ready])

  const resolved = useMemo(() => resolveTheme(preference, system), [preference, system])

  useEffect(() => {
    if (!ready) return
    applyTheme(resolved)
  }, [resolved, ready])

  const setPreference = useCallback((next) => {
    const pref = PREFERENCES.includes(next) ? next : 'system'
    setPrefState(pref)
    storePreference(pref)
  }, [])

  const value = useMemo(
    () => ({ preference, resolved, setPreference }),
    [preference, resolved, setPreference],
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
