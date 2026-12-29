import { modal, toast } from './dialog.js'
import { icon } from './icons.js'
import { escape } from './format.js'

function submit(form, run, message) {
  form.onsubmit = async event => {
    event.preventDefault()
    const button = form.querySelector('button[type=submit]')
    if (button.disabled) return
    button.disabled = true
    const error = form.querySelector('[role=alert]')
    error.hidden = true
    try {
      await run(new FormData(form))
    } catch (reason) {
      error.hidden = false
      error.textContent = !navigator.onLine ? 'Connexion Internet nécessaire.'
        : reason.status === 429 ? 'Trop de tentatives. Réessayez dans quelques minutes.' : message
    } finally { button.disabled = false }
  }
}

function editProfile(library, profile, back) {
  const local = !library.signedIn
  const dialog = modal({
    title: local ? 'FTP locale' : profile ? 'Modifier le profil' : 'Nouveau profil',
    body: `<form class="account-form">
      ${local ? '' : '<label>Nom du cycliste<input name="name" required maxlength="45" autocomplete="nickname" /></label>'}
      <label>FTP en watts <small>Facultative</small>
        <input type="number" min="1" max="600" name="ftp" placeholder="Inconnue" inputmode="numeric">
      </label>
      <p>${local ? 'Cette valeur reste sur cet appareil.' : 'Les modifications seront visibles dans Hometraine.'} Les anciennes séances conservent leur FTP.</p>
      <p role="alert" hidden></p>
      <button class="primary" type="submit">${icon('Check')}Enregistrer</button>
    </form>`,
    close: back,
  })
  const form = dialog.querySelector('form')
  if (!local) form.elements.name.value = profile?.display_name ?? ''
  form.elements.ftp.value = profile?.ftp_watts ?? ''
  submit(form, async fields => {
    const name = local ? 'Invité' : fields.get('name').trim()
    if (!name) throw Error()
    await library.saveProfile(name, Number(fields.get('ftp')) || null, profile?.id)
    if (form.isConnected && dialog.open) back()
  }, 'Enregistrement impossible. Vérifiez le nom du profil et la connexion.')
}

export function accountDialog(library, onDone = () => {}) {
  const back = () => accountDialog(library, onDone)
  const edit = profile => editProfile(library, profile, back)
  if (!library.signedIn) {
    const dialog = modal({
      title: 'Connexion',
      body: `<form class="account-form">
        <p>Utilisez votre compte Hometraine pour retrouver vos profils et vos séances dans les deux applications.</p>
        <label>Adresse e-mail<input name="email" type="email" required autocomplete="username" inputmode="email"></label>
        <label>Mot de passe<input name="password" type="password" required autocomplete="current-password"></label>
        <p hidden role="alert"></p>
        <button type="submit" class="primary">Se connecter ${icon('ArrowRight')}</button>
        <small>Les démos restent sur cet appareil. En invité, les sorties sont enregistrées localement.</small>
      </form>`,
      actions: [{ label: 'FTP du mode invité', symbol: 'Gauge', run: () => edit(library.localProfile) }],
    })
    const form = dialog.querySelector('form')
    submit(form, async fields => {
      await library.signIn(fields.get('email').trim(), fields.get('password'))
      form.reset()
      if (form.isConnected && dialog.open) back()
    }, 'Connexion impossible. Vérifiez vos identifiants Hometraine et votre accès à Internet.')
    return
  }
  const profiles = library.profiles
  const dialog = modal({
    title: 'Mes profils',
    body: `<p class="account-email">${escape(library.email)}</p>
      <div class="profile-list">${profiles.map((profile, i) => `<div>
        <button data-profile="${i}" aria-pressed="${profile.id === library.profile?.id}">
          ${icon(profile.id === library.profile?.id ? 'Check' : 'UserRound')}
          <span><b>${escape(profile.display_name)}</b><small>${profile.ftp_watts ? 'FTP ' + Number(profile.ftp_watts) + ' W' : 'FTP inconnue'}</small></span>
        </button>
        <button class="square" data-edit="${i}" aria-label="Modifier le profil">${icon('Pencil')}</button>
      </div>`).join('')}</div>
      ${library.unavailable ? '<p>Accès à Supabase indisponible. Les séances en attente restent sur cet appareil.</p>'
        : !profiles.length ? '<p>Créez un profil pour enregistrer vos séances de vélo.</p>' : ''}
      <button data-new class="secondary-button">${icon('UserRoundPlus')}Nouveau profil</button>
      <button data-reload class="refresh-link">${icon('RefreshCw')}Actualiser les profils</button>`,
    actions: [
      ...(library.profile ? [{ label: 'Continuer', style: 'primary', symbol: 'ArrowRight', run: onDone }] : []),
      { label: 'Déconnexion', symbol: 'LogOut', run: async () => {
        try { await library.signOut(); toast('Compte déconnecté') }
        catch { toast('Déconnexion impossible. Réessayez en ligne.') }
      } },
    ],
  })
  for (const button of dialog.querySelectorAll('[data-profile]')) {
    button.onclick = () => {
      library.select(profiles[Number(button.dataset.profile)].id)
      dialog.close()
      onDone()
    }
  }
  for (const button of dialog.querySelectorAll('[data-edit]')) {
    button.onclick = () => edit(profiles[Number(button.dataset.edit)])
  }
  dialog.querySelector('[data-new]').onclick = () => edit(null)
  const reload = dialog.querySelector('[data-reload]')
  reload.onclick = async () => {
    reload.disabled = true
    await library.retry()
    if (reload.isConnected && dialog.open) back()
  }
}
