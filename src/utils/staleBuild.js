// After a new version is published, a page that was already open still asks for the old screen files, which the
// website no longer has ("Failed to fetch dynamically imported module"). Load the new version instead of showing
// "Screen crashed": reload once; if it still fails a minute later, the error is real and is shown.
const KEY = 'remedacare.staleReloadAt'
export const isStaleBuildError = (error) =>
  /dynamically imported module|importing a module script failed|error loading dynamically|loading chunk|loading css chunk|failed to load module script/i.test(String(error?.message || error || ''))

/** true when it reloaded (the caller shows nothing more). */
export function reloadForNewVersion() {
  try {
    const last = Number(sessionStorage.getItem(KEY) || 0)
    if (Date.now() - last < 60000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch { /* private mode: still reload once */ }
  window.location.reload()
  return true
}

export function installStaleBuildReload() {
  window.addEventListener('vite:preloadError', (event) => { if (reloadForNewVersion()) event.preventDefault?.() })
  window.addEventListener('unhandledrejection', (event) => { if (isStaleBuildError(event.reason)) reloadForNewVersion() })
}
