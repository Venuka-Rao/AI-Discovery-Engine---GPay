'use client'

import { useEffect, useState } from 'react'
import ThemeMenu from './ThemeMenu.js'

export const NAV_ITEMS = [
  { id: 'overview', label: 'Overview', icon: 'dashboard' },
  { id: 'insights', label: 'What we heard', icon: 'insights' },
  { id: 'segments', label: 'Who said it', icon: 'groups' },
  { id: 'opportunities', label: 'Opportunity ideas', icon: 'flag' },
  { id: 'evidence', label: 'Read the evidence', icon: 'manage_search' },
  { id: 'live', label: 'Try live AI', icon: 'smart_toy' },
  { id: 'method', label: 'How we did this', icon: 'menu_book' },
]

export default function AppShell({ pageId, onNavigate, children }) {
  const [drawerOpen, setDrawer] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const current = NAV_ITEMS.find((n) => n.id === pageId) || NAV_ITEMS[0]

  useEffect(() => {
    setDrawer(false)
  }, [pageId])

  return (
    <div className="app-shell">
      <header className="app-header">
        <button
          type="button"
          className="menu-toggle"
          aria-label={drawerOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={drawerOpen}
          onClick={() => setDrawer((v) => !v)}
        >
          <span className="material-symbols-outlined" aria-hidden>
            {drawerOpen ? 'close' : 'menu'}
          </span>
        </button>
        <div className="app-header-brand">
          <span className="eyebrow">Shared expense discovery</span>
          <span className="disclaimer">Student research prototype · not an official Google product</span>
        </div>
        <span className="app-header-page">{current.label}</span>
        <div className="app-header-spacer" />
        <ThemeMenu />
      </header>

      {drawerOpen ? (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setDrawer(false)}
        />
      ) : null}

      <aside
        className={`app-sidebar${collapsed ? ' collapsed' : ''}${drawerOpen ? ' open' : ''}`}
        aria-label="Primary"
      >
        <div className="line" style={{ marginTop: 0 }}>
          <button
            type="button"
            className="ghost"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => setCollapsed((v) => !v)}
          >
            <span className="material-symbols-outlined" aria-hidden>
              {collapsed ? 'chevron_right' : 'chevron_left'}
            </span>
          </button>
        </div>
        <nav>
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="nav-item"
              aria-current={pageId === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="material-symbols-outlined" aria-hidden>
                {item.icon}
              </span>
              <span className="nav-label">{item.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <main className="app-main" id="main-content">
        <header className="page-header">
          <h1 className="title-page">{current.label}</h1>
        </header>
        <div className="page-body">{children}</div>
      </main>
    </div>
  )
}
