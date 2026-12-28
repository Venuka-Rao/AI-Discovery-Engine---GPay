'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { useTheme } from './ThemeProvider.js'

const OPTIONS = [
  { id: 'light', label: 'Light', icon: 'light_mode' },
  { id: 'dark', label: 'Dark', icon: 'dark_mode' },
  { id: 'system', label: 'System default', icon: 'brightness_auto' },
]

export default function ThemeMenu() {
  const { preference, setPreference } = useTheme()
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)
  const listId = useId()
  const current = OPTIONS.find((o) => o.id === preference) || OPTIONS[2]

  useEffect(() => {
    if (!open) return
    const onDoc = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="theme-menu" ref={rootRef}>
      <button
        type="button"
        className="theme-menu-btn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`Appearance: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="material-symbols-outlined" aria-hidden>
          {current.icon}
        </span>
        <span className="caption">Appearance</span>
      </button>
      {open ? (
        <ul id={listId} className="theme-menu-list" role="listbox" aria-label="Display mode">
          {OPTIONS.map((opt) => (
            <li key={opt.id} role="option" aria-selected={preference === opt.id}>
              <button
                type="button"
                aria-checked={preference === opt.id}
                onClick={() => {
                  setPreference(opt.id)
                  setOpen(false)
                }}
              >
                <span className="material-symbols-outlined" aria-hidden>
                  {opt.icon}
                </span>
                {opt.label}
                {preference === opt.id ? (
                  <span className="material-symbols-outlined check" aria-hidden>
                    check
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
