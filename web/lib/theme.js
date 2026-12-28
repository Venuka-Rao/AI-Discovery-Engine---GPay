/** Display preference vs resolved theme. Preference may be system; resolved is always light|dark. */

export const PREFERENCE_KEY = 'discovery_display_mode'
export const PREFERENCES = ['system', 'light', 'dark']

export function getSystemTheme() {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function getStoredPreference() {
  try {
    const v = window.localStorage.getItem(PREFERENCE_KEY)
    if (PREFERENCES.includes(v)) return v
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

export function storePreference(pref) {
  try {
    window.localStorage.setItem(PREFERENCE_KEY, pref)
  } catch {
    /* ignore */
  }
}

export function resolveTheme(preference, systemTheme) {
  const pref = PREFERENCES.includes(preference) ? preference : 'system'
  if (pref === 'system') return systemTheme === 'dark' ? 'dark' : 'light'
  return pref
}

export function applyTheme(resolved) {
  if (typeof document === 'undefined') return
  const theme = resolved === 'dark' ? 'dark' : 'light'
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.colorScheme = theme
}

/** Inline bootstrap — keep in sync with layout.js anti-flash script. */
export const THEME_BOOTSTRAP = `(function(){try{var k=${JSON.stringify(PREFERENCE_KEY)};var p=localStorage.getItem(k);if(p!=='light'&&p!=='dark'&&p!=='system')p='system';var sys=window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var t=p==='system'?sys:p;document.documentElement.setAttribute('data-theme',t);document.documentElement.style.colorScheme=t;}catch(e){document.documentElement.setAttribute('data-theme','light');}})();`
