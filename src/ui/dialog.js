import { icon } from './icons.js'
import { rangeFill } from './format.js'

let timer
export function toast(text) {
  const hint = document.getElementById('toast')
  clearTimeout(timer)
  hint.hidden = false
  hint.textContent = text
  timer = setTimeout(() => { hint.hidden = true }, 2500)
}

export function modal({ title, body = '', actions = [], close }) {
  const dialog = document.querySelector('dialog')
  if (dialog.open) dialog.close()
  dialog.innerHTML = `
    <div class="dialog-title">
      <h2 id="modal-title">${title}</h2>
      <button class="round" data-close aria-label="Fermer">${icon('X')}</button>
    </div>
    <div class="dialog-body">${body}</div>
    <div class="dialog-actions">${actions.map(({ label, symbol, style = 'secondary-button' }, i) =>
      `<button class="${style}" data-modal-action="${i}">${symbol ? icon(symbol) : ''}${label}</button>`).join('')}
    </div>`
  function dismiss() {
    dialog.close()
    close?.()
  }
  dialog.oncancel = e => { e.preventDefault(); dismiss() }
  dialog.onclick = e => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.hasAttribute('data-close')) dismiss()
    if (button.dataset.modalAction !== undefined) {
      dialog.close()
      actions[Number(button.dataset.modalAction)].run()
    }
  }
  dialog.showModal()
  return dialog
}

export function settings(options, onDone) {
  const dialog = modal({
    title: 'Réglages',
    body: `
      <div>
        <div class="option-heading">Qualité graphique</div>
        <div class="segments" role="group" aria-label="Qualité graphique">
          <button data-quality="medium" aria-pressed="${options.quality === 'medium'}">Moyenne</button>
          <button data-quality="high" aria-pressed="${options.quality === 'high'}">Élevée</button>
        </div>
      </div>
      <div>
        <div class="option-row">
          <label for="intensity">Intensité de la pente</label><output for="intensity"></output>
        </div>
        <input id="intensity" type="range" min="0" max="100" step="5" value="${options.intensity}">
        <small>Sur un home trainer FTMS compatible, 50 % transmet la moitié de la pente. La route virtuelle reste identique.</small>
      </div>
      <div class="option-row">
        <label for="wheel">Circonférence de roue <small>Capteur de vitesse, en mm</small></label>
        <input id="wheel" type="number" min="50" max="3500" value="${options.wheel}" inputmode="numeric">
      </div>
      <div>
        <div class="option-heading">Ambiance sonore</div>
        <div class="segments" role="group" aria-label="Ambiance sonore">
          <button data-sound="true" aria-pressed="${options.sound}">Activée</button>
          <button data-sound="false" aria-pressed="${!options.sound}">Muet</button>
        </div>
      </div>`,
    actions: [{ label: 'Valider', symbol: 'Check', style: 'primary', run: onDone }],
    close: onDone,
  })
  const range = dialog.querySelector('#intensity')
  range.oninput = () => {
    options.intensity = range.valueAsNumber
    rangeFill(range)
    dialog.querySelector('output').textContent = range.value + ' %'
  }
  range.oninput()
  const wheel = dialog.querySelector('#wheel')
  wheel.onchange = () => {
    if (wheel.value && wheel.validity.valid) options.wheel = wheel.valueAsNumber
    wheel.value = options.wheel
  }
  const choices = dialog.querySelectorAll('[data-quality]')
  for (const button of choices) {
    button.onclick = () => {
      options.quality = button.dataset.quality
      choices.forEach(el => el.setAttribute('aria-pressed', el === button))
    }
  }
  const soundChoices = dialog.querySelectorAll('[data-sound]')
  for (const button of soundChoices) {
    button.onclick = () => {
      options.sound = button.dataset.sound === 'true'
      soundChoices.forEach(el => el.setAttribute('aria-pressed', el === button))
    }
  }
}


