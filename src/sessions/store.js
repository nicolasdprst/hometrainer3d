// Les résumés légers sont lus sans charger les séries de toutes les sorties.
// Une transaction commune garantit la cohérence des deux magasins.
let connection
function open() {
  return connection ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('velosim.rides', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      const sessions = db.createObjectStore('sessions', { keyPath: ['account', 'id'] })
      sessions.createIndex('byAccount', 'account')
      db.createObjectStore('series')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transaction(mode, run) {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['sessions', 'series'], mode)
    const result = run(tx.objectStore('sessions'), tx.objectStore('series'))
    tx.oncomplete = () => resolve(result?.result)
    tx.onabort = () => reject(tx.error || Error('Écriture locale interrompue'))
  })
}

export const store = {
  list: account => transaction('readonly', sessions => sessions.index('byAccount').getAll(account)),
  get: (account, id) => transaction('readonly', sessions => sessions.get([account, id])),
  data: (account, id) => transaction('readonly', (_, series) => series.get([account, id])),
  save: (item, data) => transaction('readwrite', (sessions, series) => {
    sessions.put(item)
    if (data) series.put(data, [item.account, item.id])
  }),
  delete: (account, id) => transaction('readwrite', (sessions, series) => {
    sessions.delete([account, id])
    series.delete([account, id])
  }),
  async merge(account, profile, rows) {
    // Réconcilier aussi les suppressions faites dans Hometraine. Une séance
    // en attente d'écriture conserve son résumé et ses séries locales.
    const remote = new Map(rows.map(row => [row.id, row]))
    await transaction('readwrite', (sessions, series) => {
      const request = sessions.index('byAccount').getAll(account)
      request.onsuccess = () => {
        for (const item of request.result) {
          if (item.summary.profile_id !== profile) continue
          const row = remote.get(item.id)
          remote.delete(item.id)
          if (item.status !== 'synced') continue
          if (row) sessions.put({ ...item, summary: row })
          else {
            sessions.delete([account, item.id])
            series.delete([account, item.id])
          }
        }
        for (const row of remote.values()) {
          if (row.owner_id === account && row.profile_id === profile) {
            sessions.put({ id: row.id, account, summary: row, status: 'synced' })
          }
        }
      }
    })
  },
}
