import { analyze } from '../sessions/analytics.js'
import { exportTcx } from '../sessions/tcx.js'
import { accountDialog } from './account.js'
import { modal, toast } from './dialog.js'
import { duration, escape, number } from './format.js'
import { icon, logo } from './icons.js'
import { drawGraph } from './graph.js'
import {
  activityName, comparisonPanel, date, effortPanel, feedback, keyStats, metric, reportMetrics, routeName, status,
} from './report.js'

function historyStats(rows) {
  let meters = 0, seconds = 0, watts = 0, valid = 0, count = 0
  const since = Date.now() - 30 * 86400000
  for (const { summary: s } of rows) {
    meters += s.distance_meters
    seconds += s.duration_seconds
    if (s.avg_power_watts > 0) {
      valid += s.duration_seconds
      watts += s.duration_seconds * s.avg_power_watts
    }
    if (Date.parse(s.started_at) >= since) count++
  }
  return [
    metric('Séances', rows.length), metric('Durée totale', duration(seconds)),
    metric('Distance', number(meters / 1000, 1) + ' <small>km</small>'),
    metric('Puiss. moy.', number(watts / valid) + ' <small>W</small>'),
    metric('Sur 30 jours', count),
  ].join('')
}

function historyRow(item, index) {
  const s = item.summary
  return `<button class="history-entry" data-session="${index}">
    <span class="activity-symbol">${icon(s.activity_type === 'elliptical' ? 'Activity' : 'Bike')}</span>
    <span class="entry-name"><b>${routeName(s)}</b><small>${date(s.started_at)} · ${activityName(s)}</small></span>
    <span>${duration(s.duration_seconds)}</span>
    <span>${number(s.distance_meters / 1000, 2)} <small>km</small></span>
    <span>${number(s.avg_power_watts)} <small>W</small></span>
    ${status(item)}${icon('ChevronRight')}
  </button>`
}

const action = (id, symbol, label, style = 'secondary-button') =>
  `<button data-journal="${id}" class="${style}" aria-label="${label}" title="${label}">${icon(symbol)}${style === 'round' ? '' : label}</button>`

export class Journal {
  constructor(el, library, menu) {
    this.el = el
    this.library = library
    this.menu = menu
    this.version = 0
    this.el.onclick = e => this.click(e.target.closest('button'))
    this.library.addEventListener('change', () => {
      if (el.hidden) return
      if (!this.library.matches(this.scope)) this.close()
      else this.refreshStatus()
    })
  }

  show(page, actions) {
    this.version++
    this.scope = this.library.scope
    this.page = page
    this.menu.el.hidden = true
    this.el.hidden = false
    this.el.scrollTop = 0
    this.el.innerHTML = `<div class="journal-inner">
      <div class="journal-head">${logo()}<div>${actions}</div></div>
      <section id="journal-content"></section></div>`
    this.content = this.el.querySelector('#journal-content')
    return this.version
  }

  close() {
    this.version++
    this.el.hidden = true
    this.el.replaceChildren()
    this.item = this.data = this.analysis = null
    this.menu.show(0)
  }

  async history(keepFilter = false) {
    if (!this.library.profile) return accountDialog(this.library, () => this.history())
    if (!keepFilter) this.filter = null
    const version = this.show('history', action('refresh', 'RefreshCw', 'Actualiser') +
      action('home', 'Home', 'Accueil', 'primary'))
    this.content.innerHTML = '<div class="empty-state">Lecture de l’historique…</div>'
    const signedIn = this.library.signedIn
    const draw = async note => {
      const rows = await this.library.list().catch(() => null)
      if (version !== this.version) return
      if (!rows) {
        this.content.innerHTML = '<div class="empty-state">Stockage local inaccessible. Vérifiez les autorisations du navigateur.</div>'
        return
      }
      this.rows = rows
      this.note = note
      this.renderHistory()
    }
    await draw(signedIn && navigator.onLine ? 'Synchronisation…' : '')
    if (!signedIn || version !== this.version) return
    try {
      await this.library.refresh()
      await draw(!navigator.onLine || this.library.unavailable ? 'Mode local · Synchronisation en attente' : 'Historique partagé avec Hometraine')
    } catch { await draw('Accès à Supabase interrompu · Historique local') }
  }

  renderHistory() {
    const all = this.rows
    const list = all.filter(r => !r.demo)
    const groups = [
      ['all', 'Toutes', list],
      ['cycling', 'Vélo', list.filter(r => r.summary.activity_type !== 'elliptical')],
      ['elliptical', 'Elliptique', list.filter(r => r.summary.activity_type === 'elliptical')],
      ['demo', 'Démos', all.filter(r => r.demo)],
    ]
    this.filter ??= list.length || !all.length ? 'all' : 'demo'
    const rows = groups.find(([id]) => id === this.filter)[2]
    this.visibleRows = rows
    const profile = this.library.profile
    this.content.innerHTML = `
      <div class="journal-title">
        <div><p class="eyebrow">${escape(profile.display_name)} ${profile.ftp_watts ? '· FTP ' + Number(profile.ftp_watts) + ' W' : ''}</p>
          <h1>Mes séances</h1></div>
        <p class="sync-note">${this.note || (this.library.signedIn ? '' : 'Historique local · Connectez-vous pour retrouver Hometraine')}</p>
      </div>
      <div class="journal-stats history-stats">${historyStats(rows)}</div>
      <div class="view-tabs">${groups.map(([id, label, group]) =>
        `<button data-filter="${id}" aria-pressed="${id === this.filter}">${label}<small>${group.length}</small></button>`).join('')}</div>
      <div class="history-table record-card">${rows.length ? rows.map(historyRow).join('') :
        `<div class="empty-state">${icon('History')}<h3>Aucune séance ici</h3>
        <p>Les sorties d’au moins dix secondes actives apparaîtront ici.</p>
        ${!this.library.signedIn ? action('login','UserRound','Se connecter') : ''}</div>`}
      </div>`
  }

  async finish(result) {
    const { summary, data } = result
    if (!this.library.matches([summary.owner_id ?? 'guest', summary.profile_id])) {
      this.close()
      try {
        await this.library.save(result)
        toast(result.eligible ? 'Séance conservée sur le profil de départ.' : 'Moins de dix secondes actives.')
      } catch { toast('Enregistrement impossible sur cet appareil.') }
      return
    }
    const { gain, demo, estimated } = data.velosim
    const temp = { id: summary.id, summary, gain, demo, estimated, status: 'saving' }
    const version = this.showReport(temp, data, true)
    try {
      const item = await this.library.save(result)
      if (version !== this.version) return
      this.item = item
      this.showStatus()
      if (this.library.signedIn && !demo) {
        this.library.refresh().then(() => {
          if (version === this.version && this.panel === 'comparison') this.renderPanel()
        }).catch(() => {})
      }
    } catch {
      if (version !== this.version) return
      this.item.status = 'error'
      this.showStatus()
    }
  }

  async open(item) {
    const version = this.show('loading', action('history', 'ArrowLeft', 'Historique'))
    this.content.innerHTML = '<div class="empty-state">Ouverture de la séance…</div>'
    const data = await this.library.detail(item.id).catch(() => null)
    if (version === this.version) this.showReport(item, data, false)
  }

  showReport(item, data, justFinished) {
    this.item = item
    this.data = data
    const s = item.summary
    const ftp = s.ftp_at_session_watts ?? this.library.profile?.ftp_watts
    this.analysis = analyze(data, ftp)
    this.ftp = ftp
    this.panel = 'overview'
    const version = this.show('detail',
      (justFinished && data.velosim?.completed
        ? action('routes','ArrowLeft','Parcours') + action('restart','Play','Relancer') : '') +
      action('history', justFinished ? 'History' : 'ArrowLeft', 'Historique') +
      (data?.time?.length ? action('export', 'Download', s.activity_type === 'elliptical' ? 'Exporter TCX' : 'Exporter FIT (Virtual Ride)') : '') +
      '<span id="delete-slot"></span>' + action('home', 'Home', 'Accueil', 'primary'))
    this.content.innerHTML = `
      <div class="journal-title">
        <div><p class="eyebrow">${justFinished ? 'Sortie terminée' : activityName(s)} · ${date(s.started_at)} · ${escape(this.library.profile?.display_name || 'Invité')}</p>
          <h1>${routeName(s)}</h1></div>
        <div id="save-state" role="status"></div>
      </div>
      ${item.estimated || data?.velosim?.estimated ? '<p class="estimate-note">La puissance inclut des estimations.</p>' : ''}
      <div class="journal-stats">${reportMetrics(s, data?.velosim?.gain ?? item.gain)}</div>
      <div class="view-tabs">
        <button data-panel="overview">${icon('ChartNoAxesCombined')}Graphiques</button>
        <button data-panel="effort">${icon('Activity')}Analyse</button>
        <button data-panel="comparison">${icon('Trophy')}Comparaison</button>
      </div>
      <div class="report-panel"></div><div class="feedback-slot"></div>`
    this.showStatus()
    this.renderPanel()
    return version
  }

  async refreshStatus() {
    const current = this.version
    if (this.page !== 'detail' || !this.item) return
    const saved = await this.library.lookup(this.item.id).catch(() => null)
    if (current === this.version && saved) {
      this.item = saved
      this.showStatus()
    }
  }

  showStatus() {
    this.el.querySelector('#save-state').innerHTML = status(this.item)
    const stored = !['saving','short','error'].includes(this.item.status)
    this.el.querySelector('#delete-slot').innerHTML = stored ? action('delete','Trash2','Supprimer','round') : ''
    this.el.querySelector('.feedback-slot').innerHTML = stored ? feedback(this.item.summary) : ''
  }

  async renderPanel() {
    const panel = this.el.querySelector('.report-panel')
    for (const tab of this.el.querySelectorAll('[data-panel]')) tab.setAttribute('aria-pressed', tab.dataset.panel === this.panel)
    panel.dataset.panel = this.panel
    const s = this.item.summary
    if (this.panel === 'overview') {
      panel.innerHTML = '<article class="record-card graph-card"></article>' + keyStats(s)
      drawGraph(panel.querySelector('.graph-card'), this.analysis.points, s, this.ftp)
    } else if (this.panel === 'effort') {
      panel.innerHTML = effortPanel(s, this.analysis, this.ftp)
    } else {
      const items = await this.library.list().catch(() => [])
      if (panel.isConnected && this.panel === 'comparison') {
        panel.innerHTML = comparisonPanel({ ...s, demo: this.item.demo }, items.map(r => ({ ...r.summary, demo: r.demo })))
      }
    }
  }

  confirmDelete() {
    const { id, summary, status } = this.item
    modal({
      title: 'Supprimer la séance ?',
      body: `<p>${routeName(summary)} · ${date(summary.started_at)}</p><p>${status === 'local' ?
        'Cette séance sera supprimée de cet appareil.' : 'Cette action supprimera la séance et ses courbes dans COL. et Hometraine.'}</p>`,
      actions: [
        { label: 'Supprimer définitivement', style: 'destructive', run: async () => {
          try {
            await this.library.remove(id)
            if (this.item?.id === id && !this.el.hidden) this.history(true)
          } catch { toast('Suppression impossible. Vérifiez votre connexion.') }
        } },
        { label: 'Annuler', run: () => {} },
      ],
    })
  }

  async click(button) {
    if (!button) return
    const { journal, session, filter, panel, rate } = button.dataset
    if (session !== undefined) return this.open(this.visibleRows[Number(session)])
    if (filter) { this.filter = filter; return this.renderHistory() }
    if (panel) { this.panel = panel; return this.renderPanel() }
    if (rate) {
      const version = this.version
      try {
        const updated = await this.library.rate(this.item.id, rate)
        if (version === this.version) { this.item = updated; this.showStatus() }
      } catch { toast('Ressenti non enregistré') }
      return
    }
    if (journal === 'login') accountDialog(this.library, () => this.history())
    if (journal === 'routes' || journal === 'restart') {
      this.close()
      this.menu.show(1)
      if (journal === 'restart') this.menu.action('start')
    }
    if (journal === 'home') this.close()
    if (journal === 'history' || journal === 'refresh') this.history(true)
    if (journal === 'delete') this.confirmDelete()
    if (journal === 'export') {
      const { summary } = this.item
      const data = this.data
      if (summary.activity_type === 'elliptical') return exportTcx(summary, data)
      try {
        const { exportFit } = await import('../sessions/fit.js')
        await exportFit(summary, data)
      } catch (error) {
        toast('Export FIT impossible. ' + error.message)
      }
    }
  }
}
