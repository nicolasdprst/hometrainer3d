import { store } from './store.js'
import { ratings } from './analytics.js'

const guest = 'guest'
const prefs = {
  read(id, fallback = null) {
    try { return JSON.parse(localStorage.getItem('velosim.' + id)) ?? fallback }
    catch { return fallback }
  },
  save(id, value) {
    try { localStorage.setItem('velosim.' + id, JSON.stringify(value)) } catch { /* Mode privé */ }
  },
}

export class Library extends EventTarget {
  constructor() {
    super()
    this.localProfile = { id: guest, display_name: 'Invité', ftp_watts: prefs.read('ftp') }
    this.account = guest
    this.profiles = []
    this.queue = Promise.resolve()
  }

  get profile() { return this.account === guest ? this.localProfile : this.profiles.find(p => p.id === this.selected) }
  get signedIn() { return this.account !== guest }
  get scope() { return [this.account, this.profile?.id] }
  matches([owner, id]) { return this.account === owner && this.profile?.id === id }
  change() { this.dispatchEvent(new Event('change')) }

  // Les opérations sur les séances passent dans une file unique pour éviter
  // qu'une réponse d'écriture ancienne écrase un ressenti plus récent.
  run(action) {
    const operation = this.queue.then(action)
    this.queue = operation.catch(() => {})
    return operation
  }

  async connect() {
    if (!this.cloud) {
      this.cloud = (await import('./cloud.js')).cloudClient()
      this.cloud.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && session?.user?.id !== this.account)) {
          setTimeout(() => this.useAccount(session?.user), 0)
        }
      })
    }
    return this.cloud
  }

  async init() {
    window.addEventListener('online', () => this.retry())
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.signedIn) this.sync()
    })
    if (!prefs.read('auth.v1')) return
    const cloud = await this.connect()
    const { data } = await cloud.auth.getSession()
    await this.useAccount(data.session?.user)
  }

  async useAccount(user) {
    const next = user?.id || guest
    if (this.account === next) return
    this.account = next
    this.email = user?.email
    this.selected = prefs.read('selected.' + next)
    this.profiles = user ? prefs.read('profiles.' + next, []) : []
    this.unavailable = false
    this.change()
    if (user) await this.retry()
  }

  async signIn(email, password) {
    const cloud = await this.connect()
    const { data, error } = await cloud.auth.signInWithPassword({ email, password })
    if (error) throw error
    await this.useAccount(data.user)
  }

  async signOut() {
    const { error } = await this.cloud.auth.signOut({ scope: 'local' })
    if (error) throw error
    await this.useAccount(null)
  }

  async retry() {
    if (!this.signedIn || !navigator.onLine) return
    const owner = this.account
    try {
      const profiles = await this.cloud.profiles(owner)
      if (this.account !== owner) return
      this.profiles = profiles.filter(p => p.owner_id === owner)
      prefs.save('profiles.' + owner, this.profiles)
      if (!this.profile && this.profiles.length === 1) this.select(this.profiles[0].id)
      this.unavailable = false
      this.sync()
    } catch { if (this.account === owner) this.unavailable = true }
    this.change()
  }

  select(id) {
    if (!this.profiles.some(p => p.id === id)) return
    this.selected = id
    prefs.save('selected.' + this.account, id)
    this.change()
  }

  async saveProfile(name, ftp, id) {
    if (!this.signedIn) {
      this.localProfile.ftp_watts = ftp
      prefs.save('ftp', ftp)
      this.change()
      return
    }
    const owner = this.account
    const before = this.profiles.find(p => p.id === id)
    const saved = await this.cloud.saveProfile(owner, id, name, ftp, before?.ftp_watts !== ftp)
    if (owner !== this.account || saved.owner_id !== owner) throw Error('Compte modifié')
    this.profiles = [...this.profiles.filter(p => p.id !== saved.id), saved]
    prefs.save('profiles.' + owner, this.profiles)
    this.select(saved.id)
  }

  async save({ summary, data, eligible }) {
    const meta = data.velosim
    const account = summary.owner_id || guest
    const item = {
      account, id: summary.id, summary, demo: meta.demo, gain: meta.gain, estimated: meta.estimated,
      status: !eligible ? 'short' : meta.demo || account === guest ? 'local' : 'upload',
    }
    if (!eligible) return item
    await this.run(() => store.save(item, data))
    if (item.status === 'upload') this.sync()
    return item
  }

  sync() {
    if (!this.signedIn || !navigator.onLine) return Promise.resolve()
    const owner = this.account
    return this.run(async () => {
      if (this.account !== owner) return
      const items = await store.list(owner)
      for (const item of items) {
        const { summary, status, id } = item
        if (this.account !== owner) return
        if (!['upload', 'feedback'].includes(status) || item.demo || summary.owner_id !== owner) continue
        try {
          if (status === 'upload') await this.cloud.upload(summary, await store.data(owner, id))
          if (status === 'feedback' || summary.feedback_rating) await this.cloud.feedback(summary)
          await store.save({ ...item, status: 'synced' })
          this.change()
        } catch {
          this.unavailable = true
          this.change()
        }
      }
    }).catch(() => { this.unavailable = true; this.change() })
  }

  async refresh() {
    if (!this.signedIn || !this.profile || !navigator.onLine) return
    const scope = this.scope
    await this.sync()
    return this.run(async () => {
      if (!this.matches(scope)) return
      const rows = await this.cloud.history(...scope)
      if (this.matches(scope)) await store.merge(...scope, rows)
    })
  }

  async list() {
    const scope = this.scope
    const items = await store.list(scope[0])
    if (!this.matches(scope)) return []
    return items.filter(item => item.summary.profile_id === scope[1])
      .sort((a,b) => b.summary.started_at.localeCompare(a.summary.started_at))
  }

  async lookup(id) {
    const scope = this.scope
    const item = await store.get(scope[0], id)
    return this.matches(scope) && item?.summary.profile_id === scope[1] ? item : null
  }

  async detail(id) {
    const scope = this.scope
    const item = await this.lookup(id)
    if (!item) throw Error('Séance introuvable')
    let data = await store.data(scope[0], id)
    if (!data && this.signedIn && this.matches(scope) && navigator.onLine) {
      data = await this.cloud.detail(...scope, id)
      if (data) await this.run(async () => {
        const current = await this.lookup(id)
        if (this.matches(scope) && current) {
          current.gain = data.velosim?.gain
          current.estimated = !!data.velosim?.estimated
          await store.save(current, data)
        }
      })
    }
    if (!this.matches(scope)) throw Error('Profil modifié')
    return data
  }

  async rate(id, rating) {
    if (!ratings.some(([value]) => value === rating)) throw Error('Ressenti inconnu')
    const result = await this.run(async () => {
      const item = await this.lookup(id)
      if (!item) throw Error('Séance introuvable')
      item.summary.feedback_rating = rating
      item.summary.feedback_at = new Date().toISOString()
      if (item.status === 'synced') item.status = 'feedback'
      await store.save(item)
      return item
    })
    this.sync()
    return result
  }

  async remove(id) {
    await this.run(async () => {
      const item = await this.lookup(id)
      if (!item) return
      if (item.status !== 'local') {
        if (!this.signedIn || !navigator.onLine) throw Error('Connexion requise')
        await this.cloud.remove(item.summary)
      }
      await store.delete(item.account, id)
    })
    this.change()
  }
}
