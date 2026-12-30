import { useSyncExternalStore } from 'react'

// Kleiner Hash-Router: funktioniert auf GitHub Pages ohne Server-Regeln
// und unterstützt die Zurück-Wischgeste von iOS.
const depth = () => (history.state?.depth as number) ?? 0
const scroll = new Map<number, number>()
let restore = false

history.scrollRestoration = 'manual'
addEventListener('popstate', () => { restore = true })
addEventListener('scroll', () => scroll.set(depth(), scrollY), { passive: true })

function subscribe(cb: () => void) {
  addEventListener('popstate', cb)
  addEventListener('gym:navigate', cb)
  return () => {
    removeEventListener('popstate', cb)
    removeEventListener('gym:navigate', cb)
  }
}

export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash.slice(1) || '/training')

export function go(path: string, replace = false) {
  restore = false
  if (replace) history.replaceState({ depth: depth() }, '', '#' + path)
  else history.pushState({ depth: depth() + 1 }, '', '#' + path)
  dispatchEvent(new Event('gym:navigate'))
}

export function back(fallback: string) {
  if (depth() > 0) history.back()
  else go(fallback, true)
}

export function applyScroll() {
  scrollTo(0, restore ? scroll.get(depth()) ?? 0 : 0)
}
