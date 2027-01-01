export function escape(text) {
  return String(text ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}

export function number(value, decimals = 0) {
  return Number.isFinite(value) ? value.toFixed(decimals).replace('.', ',') : '—'
}
export function duration(seconds) {
  const part = n => String(Math.floor(n)).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + part(seconds % 3600 / 60) + ':' + part(seconds % 60)
}
export function slope(value, decimals = 1) {
  const scale = 10 ** decimals
  const grade = Math.round(value * scale) / scale
  return (grade > 0 ? '+' : '') + number(grade, decimals)
}

export function rangeFill(input) {
  const k = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min))
  input.style.setProperty('--value', (100 * k) + '%')
}

export function setText(el, value) {
  const s = String(value)
  if (el.textContent !== s) el.textContent = s
}
