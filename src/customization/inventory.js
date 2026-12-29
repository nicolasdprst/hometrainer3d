const key = 'velosim.look.1'

export function loadLook() {
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    return { ...saved, owned: Array.isArray(saved?.owned) ? saved.owned : [] }
  } catch { return { owned: [] } }
}

export function saveLook(look) {
  try { localStorage.setItem(key, JSON.stringify(look)) } catch { /* Mode privé */ }
}
